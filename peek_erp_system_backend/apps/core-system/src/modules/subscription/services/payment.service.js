'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Payment Service
// Handles payment creation (with idempotency), history, refunds, and payment
// failure processing. Uses PaymentProviderService for the actual charge.
// ─────────────────────────────────────────────────────────────────────────────

const { Payment, Subscription, Card, sequelize } = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const { PAYMENT_STATUS, NOTIFICATION_TYPE } = require('../constants/subscription.constants');
const PaymentProvider = require('./paymentProvider.service');
const ScopeService = require('../../rbac/services/scope.service');
const { notify } = require('./subscriptionNotifier.service');

class PaymentService {
  // ─────────────────────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────────────────────

  /** The payment must be of the given business, and the caller must belong to it. */
  static _assertBusinessOwnership(payment, requestedBusinessId, actorContext) {
    ScopeService.assertBusinessInScope(actorContext, payment.business_id);
    if (requestedBusinessId && payment.business_id !== requestedBusinessId) {
      throw ApiError.forbidden(
        'Access denied: payment belongs to a different business',
        'CROSS_BUSINESS_ACCESS',
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Create Payment (with idempotency)
  // ─────────────────────────────────────────────────────────────

  /**
   * Record a payment (super admin only, the provider behind it is a stand-in). It does not extend
   * the subscription; that is SubscriptionService.renewSubscription. Idempotent: if a payment with the same
   * invoice_number + business_id + succeeded status already exists, return it.
   *
   * Wraps the provider charge and DB insert in a Sequelize transaction to
   * prevent partial writes on concurrent requests.
   *
   * @param {object} actorContext - { userUuid }
   * @param {object} dto
   */
  static async createPayment(actorContext, dto) {
    const {
      business_id,
      subscription_uuid,
      amount,
      payment_method,
      payment_provider,
      payment_date,
      invoice_number,
      card_uuid,
      metadata,
    } = dto;

    // ── Idempotency check ──────────────────────────────────────
    if (invoice_number) {
      const existing = await Payment.findOne({
        where: {
          business_id,
          invoice_number,
          payment_status: PAYMENT_STATUS.SUCCEEDED,
        },
      });
      if (existing) {
        return existing; // Return existing succeeded payment without re-charging
      }
    }

    // ── Validate subscription belongs to the business ─────────
    const subscription = await Subscription.findOne({
      where: { uuid: subscription_uuid, business_id },
    });
    if (!subscription) {
      throw ApiError.notFound('Subscription not found for this business', 'SUBSCRIPTION_NOT_FOUND');
    }

    // ── Resolve card token if card_uuid provided ───────────────
    let cardToken = null;
    if (card_uuid) {
      const card = await Card.findOne({ where: { uuid: card_uuid, business_id, is_active: true } });
      if (!card) throw ApiError.notFound('Active card not found', 'CARD_NOT_FOUND');
      cardToken = card.provider_token;
    }

    // ── DB Transaction: charge provider + insert record ───────
    const t = await sequelize.transaction();
    let payment;

    try {
      // Call payment provider
      const chargeResult = await PaymentProvider.createCharge({
        amount: parseFloat(amount),
        currency: subscription.currency_code || 'USD',
        idempotencyKey: invoice_number || `pay_${business_id}_${Date.now()}`,
        cardToken,
        metadata: { business_id, subscription_uuid, ...(metadata || {}) },
      });

      payment = await Payment.create(
        {
          business_id,
          subscription_uuid,
          amount: parseFloat(amount),
          payment_method,
          payment_provider,
          provider_transaction_id: chargeResult.transaction_id,
          payment_status: PAYMENT_STATUS.SUCCEEDED,
          payment_date: new Date(payment_date),
          invoice_number: invoice_number || null,
          refund_amount: 0,
          metadata: { ...metadata, provider_response: chargeResult },
          created_by: actorContext.userUuid,
        },
        { userId: actorContext.userUuid, transaction: t },
      );

      await t.commit();

      // Non-blocking notification
      notify(business_id, {
        type: NOTIFICATION_TYPE.PAYMENT_SUCCESS,
        title: 'Payment recorded',
        message: `A subscription payment of ${subscription.currency_code} ${parseFloat(amount)} was recorded.`,
      });

      return payment;
    } catch (err) {
      await t.rollback();

      // Record the failed attempt in the DB (outside transaction since it rolled back)
      await Payment.create(
        {
          business_id,
          subscription_uuid,
          amount: parseFloat(amount),
          payment_method,
          payment_provider,
          payment_status: PAYMENT_STATUS.FAILED,
          payment_date: new Date(payment_date),
          failure_reason: err.message,
          invoice_number: invoice_number || null,
          refund_amount: 0,
          created_by: actorContext.userUuid,
        },
        { userId: actorContext.userUuid },
      ).catch(() => null); // Best-effort

      // A failed payment takes nothing away: access follows the dates of the subscription
      notify(business_id, {
        type: NOTIFICATION_TYPE.PAYMENT_FAILED,
        title: 'Payment failed',
        message: `A subscription payment of ${subscription.currency_code} ${parseFloat(amount)} failed: ${err.message}`,
        priority: 'HIGH',
      });

      throw ApiError.badRequest(`Payment processing failed: ${err.message}`, 'PAYMENT_FAILED');
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Get Payment History
  // ─────────────────────────────────────────────────────────────

  /**
   * Get paginated payment history for a business.
   *
   * @param {string} businessId
   * @param {object} filters - { status, subscription_uuid, date_from, date_to, page, limit }
   * @param {object} actorContext
   */
  static async getPaymentHistory(businessId, filters = {}, actorContext) {
    ScopeService.assertBusinessInScope(actorContext, businessId);
    const { status, subscription_uuid, date_from, date_to, page = 1, limit = 20 } = filters;

    const safePage = Math.max(1, parseInt(page, 10));
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const offset = (safePage - 1) * safeLimit;

    const where = { business_id: businessId };
    if (status) where.payment_status = status;
    if (subscription_uuid) where.subscription_uuid = subscription_uuid;
    if (date_from) where.payment_date = { [Op.gte]: new Date(date_from) };
    if (date_to) {
      where.payment_date = where.payment_date
        ? { ...where.payment_date, [Op.lte]: new Date(date_to) }
        : { [Op.lte]: new Date(date_to) };
    }

    const { count, rows } = await Payment.findAndCountAll({
      where,
      include: [
        { association: 'subscription', attributes: ['uuid', 'status', 'subscription_plan_uuid'] },
      ],
      order: [['payment_date', 'DESC']],
      limit: safeLimit,
      offset,
    });

    return {
      payments: rows,
      pagination: {
        total: count,
        page: safePage,
        limit: safeLimit,
        pages: Math.ceil(count / safeLimit),
      },
    };
  }

  // ─────────────────────────────────────────────────────────────
  // Get Payment by UUID
  // ─────────────────────────────────────────────────────────────

  /**
   * @param {string} uuid
   * @param {string} businessId
   * @param {object} actorContext
   */
  static async getPaymentByUuid(uuid, businessId, actorContext) {
    const payment = await Payment.findByPk(uuid, {
      include: [{ association: 'subscription' }],
    });
    if (!payment) throw ApiError.notFound('Payment not found', 'PAYMENT_NOT_FOUND');

    this._assertBusinessOwnership(payment, businessId, actorContext);
    return payment;
  }

  // ─────────────────────────────────────────────────────────────
  // Refund Payment
  // ─────────────────────────────────────────────────────────────

  /**
   * Refund a payment — partial or full.
   *
   * @param {object} actorContext
   * @param {string} uuid         - Payment UUID
   * @param {object} dto          - { business_id, refund_amount, reason }
   */
  static async refundPayment(actorContext, uuid, dto) {
    const payment = await this.getPaymentByUuid(uuid, dto.business_id, actorContext);

    if (payment.payment_status !== PAYMENT_STATUS.SUCCEEDED) {
      throw ApiError.badRequest(
        `Only succeeded payments can be refunded (current status: ${payment.payment_status})`,
        'PAYMENT_NOT_REFUNDABLE',
      );
    }

    const alreadyRefunded = parseFloat(payment.refund_amount || 0);
    const maxRefundable = parseFloat(payment.amount) - alreadyRefunded;
    const requestedRefund = dto.refund_amount ? parseFloat(dto.refund_amount) : maxRefundable; // Full refund if no amount specified

    if (requestedRefund <= 0 || requestedRefund > maxRefundable) {
      throw ApiError.badRequest(
        `Refund amount must be between 0.01 and ${maxRefundable} (already refunded: ${alreadyRefunded})`,
        'INVALID_REFUND_AMOUNT',
      );
    }

    // Call provider
    const refundResult = await PaymentProvider.refundCharge({
      transactionId: payment.provider_transaction_id,
      amount: requestedRefund,
      reason: dto.reason || 'customer_request',
    });

    const newRefundTotal = alreadyRefunded + requestedRefund;
    const isFullRefund = newRefundTotal >= parseFloat(payment.amount);

    await payment.update(
      {
        refund_amount: newRefundTotal,
        refunded_at: new Date(),
        payment_status: isFullRefund ? PAYMENT_STATUS.REFUNDED : PAYMENT_STATUS.SUCCEEDED,
        metadata: {
          ...(payment.metadata || {}),
          refund_response: refundResult,
          refund_reason: dto.reason || 'customer_request',
        },
      },
      { userId: actorContext.userUuid },
    );

    return payment.reload();
  }

  // ─────────────────────────────────────────────────────────────
  // Attach Payment to Subscription
  // ─────────────────────────────────────────────────────────────

  /**
   * Link an existing payment record to a subscription (admin utility).
   *
   * @param {string} paymentUuid
   * @param {string} subscriptionUuid
   * @param {object} actorContext
   */
  static async attachPaymentToSubscription(paymentUuid, subscriptionUuid, actorContext) {
    const payment = await Payment.findByPk(paymentUuid);
    if (!payment) throw ApiError.notFound('Payment not found', 'PAYMENT_NOT_FOUND');

    const subscription = await Subscription.findByPk(subscriptionUuid);
    if (!subscription) throw ApiError.notFound('Subscription not found', 'SUBSCRIPTION_NOT_FOUND');

    if (subscription.business_id !== payment.business_id) {
      throw ApiError.badRequest('Payment and subscription belong to different businesses', 'CROSS_BUSINESS_ACCESS');
    }

    await payment.update(
      { subscription_uuid: subscriptionUuid },
      { userId: actorContext.userUuid },
    );

    return payment.reload();
  }
}

module.exports = PaymentService;
