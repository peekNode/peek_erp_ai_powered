'use strict';

const { sequelize, SubscriptionPlan, Subscription, Payment } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const {
  SUBSCRIPTION_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHOD,
  PAYMENT_PROVIDER,
  BILLING_CYCLE_DAYS,
} = require('../constants/subscription.constants');
const { getStripe } = require('./stripe.service');

function calcNextBillingDate(fromDate, billingCycle) {
  const days = BILLING_CYCLE_DAYS[billingCycle] || 30;
  const date = new Date(fromDate);
  date.setDate(date.getDate() + days);
  return date;
}

class StripeCheckoutService {
  static async createCheckoutSession(actorContext, dto) {
    const { business_id, subscription_plan_uuid } = dto;
    if (!business_id) throw ApiError.badRequest('business_id is required', 'VALIDATION_ERROR');
    if (!subscription_plan_uuid)
      throw ApiError.badRequest('subscription_plan_uuid is required', 'VALIDATION_ERROR');

    const plan = await SubscriptionPlan.findByPk(subscription_plan_uuid);
    if (!plan) throw ApiError.notFound('Subscription plan not found', 'PLAN_NOT_FOUND');
    if (!plan.is_active) throw ApiError.badRequest('Plan is inactive', 'PLAN_INACTIVE');

    const stripe = getStripe();

    const successUrl =
      dto.success_url ||
      process.env.STRIPE_SUCCESS_URL ||
      'http://localhost:3000/subscriptions?status=success';
    const cancelUrl =
      dto.cancel_url ||
      process.env.STRIPE_CANCEL_URL ||
      'http://localhost:3000/subscriptions?status=cancel';

    const currency = String(dto.currency_code || 'usd').toLowerCase();
    const amountCents = Math.round(parseFloat(String(plan.price || 0)) * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      throw ApiError.badRequest('Plan price must be > 0 for card payments', 'INVALID_PLAN_PRICE');
    }

    const t = await sequelize.transaction();
    try {
      // Create a suspended subscription placeholder until webhook confirms payment.
      const now = new Date();
      const nextBilling = calcNextBillingDate(now, plan.billing_cycle);

      const subscription = await Subscription.create(
        {
          business_id,
          subscription_plan_uuid,
          status: SUBSCRIPTION_STATUS.SUSPENDED,
          start_date: now,
          end_date: null,
          next_billing_date: nextBilling,
          trial_ends_at: null,
          grace_period_ends_at: null,
          auto_renew: true,
          price_at_subscription: plan.price ?? 0,
          currency_code: String(dto.currency_code || 'USD').toUpperCase(),
          discount_percentage: 0,
          tax_percentage: 0,
          created_by: actorContext.userUuid,
        },
        { userId: actorContext.userUuid, transaction: t },
      );

      const invoiceNumber = `stripe_co_${business_id}_${Date.now()}_${Math.random().toString(16).slice(2)}`;

      const payment = await Payment.create(
        {
          business_id,
          subscription_uuid: subscription.uuid,
          amount: plan.price ?? 0,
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
                currency,
                product_data: { name: plan.name, description: plan.description || undefined },
                unit_amount: amountCents,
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

  static async handleWebhookEvent(event) {
    // Only handle checkout.session.completed for now.
    if (event.type !== 'checkout.session.completed') return { handled: false };

    const session = event.data.object;
    const paymentUuid = session.metadata?.payment_uuid;
    const subscriptionUuid = session.metadata?.subscription_uuid;

    if (!paymentUuid || !subscriptionUuid) {
      return { handled: true, ok: false, reason: 'missing_metadata' };
    }

    const t = await sequelize.transaction();
    try {
      const payment = await Payment.findByPk(paymentUuid, { transaction: t, lock: t.LOCK.UPDATE });
      const subscription = await Subscription.findByPk(subscriptionUuid, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      if (!payment || !subscription) {
        await t.commit();
        return { handled: true, ok: false, reason: 'not_found' };
      }

      // Idempotency: if already succeeded, no-op
      if (payment.payment_status === PAYMENT_STATUS.SUCCEEDED) {
        await t.commit();
        return { handled: true, ok: true, idempotent: true };
      }

      await payment.update(
        {
          payment_status: PAYMENT_STATUS.SUCCEEDED,
          provider_transaction_id: session.id,
          metadata: {
            ...(payment.metadata || {}),
            stripe: { session_id: session.id, payment_status: session.payment_status },
          },
        },
        { transaction: t },
      );

      await subscription.update(
        {
          status: SUBSCRIPTION_STATUS.ACTIVE,
          grace_period_ends_at: null,
        },
        { transaction: t },
      );

      await t.commit();
      return { handled: true, ok: true };
    } catch (e) {
      await t.rollback();
      throw e;
    }
  }
}

module.exports = StripeCheckoutService;
