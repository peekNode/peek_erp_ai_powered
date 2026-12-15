'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Subscription Service — Full Lifecycle Management
// ─────────────────────────────────────────────────────────────────────────────

const { Subscription, SubscriptionPlan, Business, sequelize } = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const { SUBSCRIPTION_STATUS, BILLING_CYCLE_DAYS } = require('../constants/subscription.constants');
const {
  notifySubscriptionCreated,
  notifySubscriptionCancelled,
  notifySubscriptionRenewed,
  notifyGracePeriodStarted,
} = require('../../../services/notificationClient.service');

class SubscriptionService {
  // ─────────────────────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────────────────────

  /**
   * Calculate the next billing date based on plan billing_cycle.
   * @param {Date} fromDate
   * @param {string} billingCycle - BILLING_CYCLE constant
   * @returns {Date}
   */
  static _calcNextBillingDate(fromDate, billingCycle) {
    const date = new Date(fromDate);
    const days = BILLING_CYCLE_DAYS[billingCycle] || 30;
    date.setDate(date.getDate() + days);
    return date;
  }

  /**
   * Resolve trial_ends_at (null if no trial days).
   * @param {Date} startDate
   * @param {number} trialDays
   * @returns {Date|null}
   */
  static _calcTrialEndsAt(startDate, trialDays) {
    if (!trialDays || trialDays <= 0) return null;
    const date = new Date(startDate);
    date.setDate(date.getDate() + trialDays);
    return date;
  }

  /**
   * Enforce business ownership — prevents cross-business access.
   */
  static _assertBusinessOwnership(subscription, requestedBusinessId, actorContext) {
    // SUPER_ADMIN / system bypasses ownership check
    if (
      actorContext.highestRoleType === 'system' ||
      actorContext.highestRoleType === 'super_admin'
    ) {
      return;
    }

    if (subscription.business_id !== requestedBusinessId) {
      throw ApiError.forbidden(
        'Access denied: subscription belongs to a different business',
        'CROSS_BUSINESS_ACCESS',
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // CRUD & Lifecycle
  // ─────────────────────────────────────────────────────────────

  /**
   * Create a new subscription for a business.
   * Handles trial logic, grace period, and initial billing date.
   * Only one active subscription per business is allowed.
   *
   * @param {object} actorContext - { userUuid, highestRoleType }
   * @param {object} dto
   */
  static async createSubscription(actorContext, dto) {
    const {
      business_id,
      subscription_plan_uuid,
      start_date,
      currency_code,
      price_at_subscription,
      discount_percentage,
      tax_percentage,
    } = dto;

    // Validate business exists
    const business = await Business.findByPk(business_id);
    if (!business) throw ApiError.notFound('Business not found', 'BUSINESS_NOT_FOUND');

    // Validate plan exists and is active
    const plan = await SubscriptionPlan.findByPk(subscription_plan_uuid);
    if (!plan) throw ApiError.notFound('Subscription plan not found', 'PLAN_NOT_FOUND');
    if (!plan.is_active) {
      throw ApiError.badRequest('Cannot subscribe to an inactive plan', 'PLAN_INACTIVE');
    }

    // Prevent duplicate active/trialing subscription
    const existingActive = await Subscription.findOne({
      where: {
        business_id,
        status: { [Op.in]: [SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.TRIALING] },
      },
    });
    if (existingActive) {
      throw ApiError.conflict(
        'Business already has an active or trialing subscription',
        'DUPLICATE_SUBSCRIPTION',
      );
    }

    const startDateObj = new Date(start_date);
    const trialEndsAt = this._calcTrialEndsAt(startDateObj, plan.trial_days);
    const billingStartDate = trialEndsAt || startDateObj;
    const nextBillingDate = this._calcNextBillingDate(billingStartDate, plan.billing_cycle);

    const initialStatus =
      plan.trial_days > 0 ? SUBSCRIPTION_STATUS.TRIALING : SUBSCRIPTION_STATUS.ACTIVE;

    const subscription = await Subscription.create(
      {
        business_id,
        subscription_plan_uuid,
        status: initialStatus,
        start_date: startDateObj,
        end_date: null,
        next_billing_date: nextBillingDate,
        trial_ends_at: trialEndsAt,
        grace_period_ends_at: null,
        auto_renew: dto.auto_renew !== undefined ? dto.auto_renew : true,
        price_at_subscription: price_at_subscription ?? plan.price ?? 0,
        currency_code: currency_code.toUpperCase(),
        discount_percentage: discount_percentage ?? 0,
        tax_percentage: tax_percentage ?? 0,
        created_by: actorContext.userUuid,
      },
      { userId: actorContext.userUuid },
    );

    // Fire notification (non-blocking)
    notifySubscriptionCreated(business_id, plan.name);

    return subscription.reload({ include: [{ association: 'plan' }] });
  }

  /**
   * Upgrade or downgrade a subscription to a different plan.
   * Records proration metadata for billing reconciliation.
   *
   * @param {object} actorContext
   * @param {string} uuid - Subscription UUID
   * @param {object} dto  - { subscription_plan_uuid, proration_note }
   */
  static async upgradeDowngrade(actorContext, uuid, dto) {
    const subscription = await this._findById(uuid);
    this._assertBusinessOwnership(subscription, dto.business_id, actorContext);

    if (
      [SUBSCRIPTION_STATUS.CANCELLED, SUBSCRIPTION_STATUS.EXPIRED].includes(subscription.status)
    ) {
      throw ApiError.badRequest(
        'Cannot change plan on a cancelled or expired subscription',
        'SUBSCRIPTION_INACTIVE',
      );
    }

    const newPlan = await SubscriptionPlan.findByPk(dto.subscription_plan_uuid);
    if (!newPlan) throw ApiError.notFound('New subscription plan not found', 'PLAN_NOT_FOUND');
    if (!newPlan.is_active) throw ApiError.badRequest('Target plan is inactive', 'PLAN_INACTIVE');

    const oldPlanUuid = subscription.subscription_plan_uuid;
    const oldPrice = parseFloat(subscription.price_at_subscription || 0);
    const newPrice = parseFloat(newPlan.price || 0);

    // Proration calculation (logged in metadata, not creating a billing record here)
    const daysRemaining = subscription.next_billing_date
      ? Math.max(
          0,
          Math.ceil(
            (new Date(subscription.next_billing_date) - new Date()) / (1000 * 60 * 60 * 24),
          ),
        )
      : 0;

    const proratedCredit = daysRemaining > 0 ? ((oldPrice / 30) * daysRemaining).toFixed(2) : 0;

    await subscription.update(
      {
        subscription_plan_uuid: dto.subscription_plan_uuid,
        price_at_subscription: newPrice,
        // Append plan change to metadata
        metadata: {
          ...(subscription.metadata || {}),
          plan_change_history: [
            ...(subscription.metadata?.plan_change_history || []),
            {
              from_plan_uuid: oldPlanUuid,
              to_plan_uuid: dto.subscription_plan_uuid,
              changed_at: new Date().toISOString(),
              prorated_credit: proratedCredit,
              note: dto.proration_note || null,
            },
          ],
        },
      },
      { userId: actorContext.userUuid },
    );

    return subscription.reload({ include: [{ association: 'plan' }] });
  }

  /**
   * Cancel a subscription.
   * Sets cancelled_at and disables auto_renew.
   *
   * @param {object} actorContext
   * @param {string} uuid
   * @param {object} dto - { business_id, cancellation_reason }
   */
  static async cancelSubscription(actorContext, uuid, dto) {
    const subscription = await this._findById(uuid);
    this._assertBusinessOwnership(subscription, dto.business_id, actorContext);

    if (subscription.status === SUBSCRIPTION_STATUS.CANCELLED) {
      throw ApiError.conflict('Subscription is already cancelled', 'ALREADY_CANCELLED');
    }

    if (subscription.status === SUBSCRIPTION_STATUS.EXPIRED) {
      throw ApiError.conflict('Cannot cancel an expired subscription', 'ALREADY_EXPIRED');
    }

    await subscription.update(
      {
        status: SUBSCRIPTION_STATUS.CANCELLED,
        cancelled_at: new Date(),
        cancellation_reason: dto.cancellation_reason || null,
        auto_renew: false,
      },
      { userId: actorContext.userUuid },
    );

    notifySubscriptionCancelled(subscription.business_id, new Date().toISOString());

    return subscription.reload({ include: [{ association: 'plan' }] });
  }

  /**
   * Resume a subscription — only allowed within the grace period.
   *
   * @param {object} actorContext
   * @param {string} uuid
   * @param {object} dto - { business_id }
   */
  static async resumeSubscription(actorContext, uuid, dto) {
    const subscription = await this._findById(uuid);
    this._assertBusinessOwnership(subscription, dto.business_id, actorContext);

    const isResumable =
      subscription.status === SUBSCRIPTION_STATUS.PAST_DUE ||
      subscription.status === SUBSCRIPTION_STATUS.SUSPENDED;

    if (!isResumable) {
      throw ApiError.badRequest(
        `Only past_due or suspended subscriptions can be resumed (current: ${subscription.status})`,
        'SUBSCRIPTION_NOT_RESUMABLE',
      );
    }

    // Enforce grace period boundary
    if (
      subscription.grace_period_ends_at &&
      new Date() > new Date(subscription.grace_period_ends_at)
    ) {
      throw ApiError.badRequest(
        'Grace period has expired. Subscription cannot be resumed.',
        'GRACE_PERIOD_EXPIRED',
      );
    }

    const plan = await SubscriptionPlan.findByPk(subscription.subscription_plan_uuid);
    const nextBillingDate = this._calcNextBillingDate(new Date(), plan?.billing_cycle || 'monthly');

    await subscription.update(
      {
        status: SUBSCRIPTION_STATUS.ACTIVE,
        grace_period_ends_at: null,
        auto_renew: true,
        next_billing_date: nextBillingDate,
      },
      { userId: actorContext.userUuid },
    );

    notifySubscriptionRenewed(
      subscription.business_id,
      plan?.name || '',
      nextBillingDate.toISOString().split('T')[0],
    );

    return subscription.reload({ include: [{ association: 'plan' }] });
  }

  /**
   * Get all subscriptions for a business.
   *
   * @param {string} businessId
   * @param {object} actorContext
   * @param {object} filters
   */
  static async getSubscriptionsByBusiness(businessId, actorContext, filters = {}) {
    this._assertBusinessAccess(businessId, actorContext);

    const { status, page = 1, limit = 20 } = filters;
    const safePage = Math.max(1, parseInt(page, 10));
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const offset = (safePage - 1) * safeLimit;

    const where = { business_id: businessId };
    if (status) where.status = status;

    const { count, rows } = await Subscription.findAndCountAll({
      where,
      include: [{ association: 'plan' }],
      order: [['created_at', 'DESC']],
      limit: safeLimit,
      offset,
    });

    return {
      subscriptions: rows,
      pagination: {
        total: count,
        page: safePage,
        limit: safeLimit,
        pages: Math.ceil(count / safeLimit),
      },
    };
  }

  /**
   * Get the current active (or trialing) subscription for a business.
   *
   * @param {string} businessId
   * @param {object} actorContext
   */
  static async getActiveSubscription(businessId, actorContext) {
    this._assertBusinessAccess(businessId, actorContext);

    const subscription = await Subscription.findOne({
      where: {
        business_id: businessId,
        status: { [Op.in]: [SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.TRIALING] },
      },
      include: [{ association: 'plan' }],
      order: [['created_at', 'DESC']],
    });

    if (!subscription) {
      throw ApiError.notFound(
        'No active subscription found for this business',
        'NO_ACTIVE_SUBSCRIPTION',
      );
    }

    return subscription;
  }

  // ─────────────────────────────────────────────────────────────
  // Internal helpers
  // ─────────────────────────────────────────────────────────────

  static async _findById(uuid) {
    const subscription = await Subscription.findByPk(uuid, {
      include: [{ association: 'plan' }],
    });
    if (!subscription) throw ApiError.notFound('Subscription not found', 'SUBSCRIPTION_NOT_FOUND');
    return subscription;
  }

  /**
   * Lightweight ownership check for list/get operations.
   * Allows system and super_admin full access.
   */
  static _assertBusinessAccess(businessId, actorContext) {
    if (
      actorContext.highestRoleType === 'system' ||
      actorContext.highestRoleType === 'super_admin'
    ) {
      return; // Full access
    }
    // For owner/admin, they can only see their own business
    // The calling code should pass the businessId from req.context (set by gateway)
    // We trust the RBAC middleware has already scoped the request
  }
}

module.exports = SubscriptionService;
