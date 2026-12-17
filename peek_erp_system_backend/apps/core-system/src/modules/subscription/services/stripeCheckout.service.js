'use strict';

const crypto = require('crypto');
const { sequelize, Payment } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { PAYMENT_STATUS, PAYMENT_METHOD, PAYMENT_PROVIDER } = require('../constants/subscription.constants');
const SubscriptionService = require('./subscription.service');
const { getStripe } = require('./stripe.service');

class StripeCheckoutService {
  static async createCheckoutSession(actorContext, dto) {
    const { business_id, subscription_plan_uuid } = dto;
    if (!business_id) throw ApiError.badRequest('business_id is required', 'VALIDATION_ERROR');
    if (!subscription_plan_uuid)
      throw ApiError.badRequest('subscription_plan_uuid is required', 'VALIDATION_ERROR');

    const quote = await SubscriptionService.quote(actorContext, business_id, subscription_plan_uuid);
    const { plan, amount, currency } = quote;
    const stripe = getStripe();

    const successUrl =
      dto.success_url ||
      process.env.STRIPE_SUCCESS_URL ||
      'http://localhost:3000/subscriptions?status=success';
    const cancelUrl =
      dto.cancel_url ||
      process.env.STRIPE_CANCEL_URL ||
      'http://localhost:3000/subscriptions?status=cancel';

    const t = await sequelize.transaction();
    try {
      const now = new Date();
      // Gives no access until the webhook confirms the payment
      const subscription = await SubscriptionService.createPending(actorContext, business_id, quote, t);

      const invoiceNumber = `stripe_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

      const payment = await Payment.create(
        {
          business_id,
          subscription_uuid: subscription.uuid,
          amount,
          payment_method: PAYMENT_METHOD.CARD,
          payment_provider: PAYMENT_PROVIDER.STRIPE,
          provider_transaction_id: null,
          payment_status: PAYMENT_STATUS.PENDING,
          payment_date: now,
          invoice_number: invoiceNumber,
          refund_amount: 0,
          metadata: {
            kind: 'stripe_checkout',
            plan_uuid: subscription_plan_uuid,
          },
          review_status: 'not_required',
          created_by: actorContext.userUuid,
        },
        { userId: actorContext.userUuid, transaction: t },
      );

      const session = await stripe.checkout.sessions.create(
        {
          mode: 'payment',
          line_items: [
            {
              price_data: {
                currency: currency.toLowerCase(),
                product_data: { name: plan.name, description: plan.description || undefined },
                unit_amount: Math.round(amount * 100),
              },
              quantity: 1,
            },
          ],
          success_url: successUrl,
          cancel_url: cancelUrl,
          metadata: {
            business_id,
            subscription_uuid: subscription.uuid,
            payment_uuid: payment.uuid,
            invoice_number: invoiceNumber,
          },
        },
        { idempotencyKey: invoiceNumber },
      );

      await payment.update(
        {
          provider_transaction_id: session.id,
          metadata: { ...(payment.metadata || {}), stripe_session_id: session.id },
        },
        { userId: actorContext.userUuid, transaction: t },
      );

      await t.commit();

      return {
        url: session.url,
        session_id: session.id,
        subscription_uuid: subscription.uuid,
        payment_uuid: payment.uuid,
      };
    } catch (e) {
      await t.rollback();
      throw e;
    }
  }

  /** Called after the signature has been checked. Stripe may send the same event more than once. */
  static async handleWebhookEvent(event) {
    const paid = ['checkout.session.completed', 'checkout.session.async_payment_succeeded'];
    if (!paid.includes(event.type)) return { handled: false };

    const session = event.data.object;
    if (session.payment_status !== 'paid') return { handled: true, ok: false, reason: 'not_paid_yet' };
    const paymentUuid = session.metadata?.payment_uuid;
    if (!paymentUuid) return { handled: true, ok: false, reason: 'missing_metadata' };

    const result = await sequelize.transaction(async (transaction) => {
      const payment = await Payment.findByPk(paymentUuid, { transaction, lock: transaction.LOCK.UPDATE });
      if (!payment) return { ok: false, reason: 'not_found' };
      if (payment.payment_status === PAYMENT_STATUS.SUCCEEDED) return { ok: true, idempotent: true };

      await payment.update(
        {
          payment_status: PAYMENT_STATUS.SUCCEEDED,
          provider_transaction_id: session.id,
          metadata: {
            ...(payment.metadata || {}),
            stripe: { session_id: session.id, payment_status: session.payment_status },
          },
        },
        { transaction },
      );
      return { ok: true, subscription: await SubscriptionService.activatePaid(payment, transaction) };
    });
    const { subscription, ...answer } = result;
    if (subscription) SubscriptionService.announceRenewed(subscription);
    return { handled: true, ...answer };
  }
}

module.exports = StripeCheckoutService;
