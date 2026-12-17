'use strict';

/**
 * Life of a subscription: start, renewal, change of plan, cancellation.
 *
 * Only two things extend a subscription: a payment that has been confirmed (bank transfer approved
 * by the super admin, or Stripe), and the super admin. A business can buy and cancel, never extend.
 */

const { Op } = require('sequelize');
const { Subscription, SubscriptionPlan, Business, Payment, sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const ScopeService = require('../../rbac/services/scope.service');
const {
  ACCESS_STATE,
  SUBSCRIPTION_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHOD,
  PAYMENT_PROVIDER,
  PLAN_CURRENCY,
  NOTIFICATION_TYPE,
} = require('../constants/subscription.constants');
const Access = require('./subscriptionAccess.service');
const { notify } = require('./subscriptionNotifier.service');
const { toDay, today, addDays, asTimestamp, readable, describeAccess, nextPeriod } = require('../utils/period');

const { ACTIVE, TRIALING, CANCELLED, SUSPENDED } = SUBSCRIPTION_STATUS;
const LIMITS = ['max_users', 'max_branches', 'ai_monthly_tokens'];

/** What nextPeriod() needs to know about the running subscription. */
const asCurrent = (sub) =>
  sub && {
    access: describeAccess(sub, sub.plan),
    name: sub.plan?.name,
    plan_type: sub.plan?.plan_type,
    billing_cycle: sub.plan?.billing_cycle,
    price: sub.price_at_subscription,
    start_date: sub.start_date,
    trial: sub.status === TRIALING,
  };

const asNext = (plan, price) => ({
  name: plan.name,
  plan_type: plan.plan_type,
  billing_cycle: plan.billing_cycle,
  price,
});

/** metadata for a new period: reminders start again, agreed limits stay. */
function freshMetadata(metadata, extra = {}) {
  const { alerts: _alerts, ...rest } = metadata || {};
  return { ...rest, ...extra };
}

/** Limits agreed with one business. undefined = not given, null = without limit. */
function readLimits(input) {
  if (!input) return undefined;
  const limits = {};
  for (const key of LIMITS) if (input[key] !== undefined) limits[key] = input[key] === null ? null : Number(input[key]);
  return limits;
}

class SubscriptionService {
  static _changed(businessUuid) {
    Access.invalidate(businessUuid);
  }

  /** One change per business at a time, so two approvals cannot both extend the same period. */
  static async _locked(businessUuid, transaction) {
    const business = await Business.findByPk(businessUuid, { transaction, lock: transaction.LOCK.UPDATE });
    if (!business) throw ApiError.notFound('Business not found', 'BUSINESS_NOT_FOUND');
    return business;
  }

  static async _activePlan(uuid) {
    const plan = await SubscriptionPlan.findByPk(uuid);
    if (!plan) throw ApiError.notFound('Subscription plan not found', 'PLAN_NOT_FOUND');
    if (!plan.is_active) throw ApiError.badRequest('This plan is no longer available', 'PLAN_INACTIVE');
    return plan;
  }

  static async _findById(uuid) {
    const subscription = await Subscription.findByPk(uuid, {
      include: [{ association: 'plan', paranoid: false }],
    });
    if (!subscription) throw ApiError.notFound('Subscription not found', 'SUBSCRIPTION_NOT_FOUND');
    return subscription;
  }

  /** The subscription in use; older and waiting ones cannot be changed. */
  static async _currentById(uuid) {
    const subscription = await SubscriptionService._findById(uuid);
    const current = await Access.findCurrent(subscription.business_id);
    if (current?.uuid !== uuid) {
      throw ApiError.conflict('This is not the current subscription of the business', 'NOT_CURRENT_SUBSCRIPTION');
    }
    return current;
  }

  /** Puts `replacement` in the place of the running subscription. */
  static async _retire(current, replacement, transaction) {
    if (!current || current.uuid === replacement.uuid) return;
    const status = [ACTIVE, TRIALING, SUBSCRIPTION_STATUS.PAST_DUE].includes(current.status) ? CANCELLED : current.status;
    await current.update(
      {
        status,
        cancelled_at: current.cancelled_at || new Date(),
        cancellation_reason: current.cancellation_reason || 'Replaced by another plan',
        auto_renew: false,
        metadata: { ...(current.metadata || {}), replaced_by: replacement.uuid },
      },
      { transaction },
    );
  }

  // ── Buying ────────────────────────────────────────────────────────────────

  /**
   * What this business has to pay for a plan. Comes from the plan or the price agreed with the
   * business, never from the request.
   */
  static async quote(actor, businessUuid, planUuid) {
    ScopeService.assertBusinessInScope(actor, businessUuid);
    const plan = await SubscriptionService._activePlan(planUuid);
    const current = await Access.findCurrent(businessUuid);
    const same = current?.subscription_plan_uuid === plan.uuid;
    if (!same && !plan.is_public && !ScopeService.isPlatform(actor)) {
      throw ApiError.notFound('Subscription plan not found', 'PLAN_NOT_FOUND');
    }
    const amount = Number(same ? current.price_at_subscription : plan.price);
    // Without fixed periods the dates and the price are agreed with the business
    if (!(amount > 0) || plan.billing_cycle === 'custom') {
      throw ApiError.badRequest(
        `The ${plan.name} plan is agreed individually. Please contact PeekERP.`,
        'PLAN_ON_REQUEST',
      );
    }
    if (!same) await Access.assertFits(businessUuid, plan);
    return { plan, amount, currency: same ? current.currency_code : PLAN_CURRENCY };
  }

  /** The row a payment belongs to until it is confirmed. It gives no access. */
  static createPending(actor, businessUuid, { plan, amount, currency }, transaction) {
    return Subscription.create(
      {
        business_id: businessUuid,
        subscription_plan_uuid: plan.uuid,
        status: SUSPENDED,
        start_date: today(),
        end_date: null,
        next_billing_date: null,
        auto_renew: true,
        price_at_subscription: amount,
        currency_code: currency,
        created_by: actor.userUuid,
      },
      { userId: actor.userUuid, transaction },
    );
  }

  /**
   * A payment has been confirmed: extend the running subscription, or put the new one in its place.
   * Runs in the transaction that also marks the payment as paid.
   * @returns {Promise<Subscription>} the subscription now in use
   */
  static async activatePaid(payment, transaction) {
    await SubscriptionService._locked(payment.business_id, transaction);
    const paidFor = await Subscription.findByPk(payment.subscription_uuid, {
      transaction,
      include: [{ association: 'plan', paranoid: false }],
    });
    if (!paidFor) throw ApiError.notFound('Subscription not found', 'SUBSCRIPTION_NOT_FOUND');
    const current = await Access.findCurrent(payment.business_id, { transaction });

    const period = nextPeriod(asCurrent(current), asNext(paidFor.plan, paidFor.price_at_subscription));
    const samePlan = current && current.subscription_plan_uuid === paidFor.subscription_plan_uuid;
    const target = samePlan ? current : paidFor;

    await target.update(
      {
        status: ACTIVE,
        start_date: samePlan && period.continues ? target.start_date : period.start,
        end_date: period.end,
        next_billing_date: period.end,
        trial_ends_at: null,
        grace_period_ends_at: null,
        cancelled_at: null,
        cancellation_reason: null,
        auto_renew: true,
        // Agreed limits also stay when the same plan is now paid by the year
        metadata: freshMetadata(target.metadata, period.continues && current.metadata?.limits ? { limits: current.metadata.limits } : {}),
      },
      { transaction },
    );
    await payment.update(
      {
        subscription_uuid: target.uuid,
        metadata: { ...(payment.metadata || {}), period: { from: period.start, to: period.end } },
      },
      { transaction },
    );
    if (samePlan && paidFor.uuid !== current.uuid) await paidFor.destroy({ transaction });
    if (!samePlan) await SubscriptionService._retire(current, target, transaction);
    target.plan = paidFor.plan;
    return target;
  }

  /** After the transaction of activatePaid() has been committed. */
  static announceRenewed(subscription) {
    SubscriptionService._changed(subscription.business_id);
    const until = subscription.end_date ? ` until ${readable(toDay(subscription.end_date))}` : '';
    notify(subscription.business_id, {
      type: NOTIFICATION_TYPE.SUBSCRIPTION_RENEWED,
      title: 'Subscription active',
      message: `The ${subscription.plan?.name || ''} subscription is paid and active${until}.`,
      email: true,
    });
  }

  // ── Super admin ───────────────────────────────────────────────────────────

  /**
   * Give a business its first plan, or a new one after it was blocked.
   * @param {object} dto { business_id, subscription_plan_uuid, start_date?, end_date?,
   *   price_at_subscription?, currency_code?, limits? }
   */
  static async createSubscription(actor, dto) {
    const plan = await SubscriptionService._activePlan(dto.subscription_plan_uuid);
    const limits = readLimits(dto.limits);
    const start = dto.start_date || today();

    const subscription = await sequelize.transaction(async (transaction) => {
      await SubscriptionService._locked(dto.business_id, transaction);
      const current = await Access.findCurrent(dto.business_id, { transaction });
      if (current && describeAccess(current, current.plan).state !== ACCESS_STATE.BLOCKED) {
        throw ApiError.conflict('The business already has a subscription. Change or renew that one.', 'DUPLICATE_SUBSCRIPTION');
      }
      await Access.assertFits(dto.business_id, plan, limits);

      // The trial is for new customers
      const trial = !current && plan.trial_days > 0 && !dto.end_date;
      const price = dto.price_at_subscription ?? plan.price ?? 0;
      const end = trial
        ? addDays(start, plan.trial_days)
        : dto.end_date || nextPeriod(null, asNext(plan, price), { day: start }).end;
      if (end && end < today()) {
        throw ApiError.badRequest('This period is already over. Choose a later end date.', 'VALIDATION_ERROR');
      }

      const created = await Subscription.create(
        {
          business_id: dto.business_id,
          subscription_plan_uuid: plan.uuid,
          status: trial ? TRIALING : ACTIVE,
          start_date: start,
          end_date: end,
          next_billing_date: end,
          trial_ends_at: trial ? asTimestamp(end) : null,
          auto_renew: dto.auto_renew ?? true,
          price_at_subscription: price,
          currency_code: (dto.currency_code || PLAN_CURRENCY).toUpperCase(),
          discount_percentage: dto.discount_percentage ?? 0,
          tax_percentage: dto.tax_percentage ?? 0,
          metadata: limits ? { limits } : null,
          created_by: actor.userUuid,
        },
        { userId: actor.userUuid, transaction },
      );
      await SubscriptionService._retire(current, created, transaction);
      return created;
    });

    SubscriptionService._changed(dto.business_id);
    const until = subscription.end_date ? ` until ${readable(toDay(subscription.end_date))}` : '';
    notify(dto.business_id, {
      type: NOTIFICATION_TYPE.SUBSCRIPTION_CREATED,
      title: 'Subscription active',
      message: `The ${plan.name} plan is active${until}.`,
    });
    return subscription.reload({ include: [{ association: 'plan' }] });
  }

  /**
   * Change plan, price, end date or agreed limits. Without `end_date` the dates stay as they are:
   * a change of plan alone does not give free time.
   */
  static async changeSubscription(actor, uuid, dto) {
    const before = await SubscriptionService._currentById(uuid);
    const planUuid = dto.subscription_plan_uuid || before.subscription_plan_uuid;
    const otherPlan = planUuid !== before.subscription_plan_uuid;
    const plan = otherPlan ? await SubscriptionService._activePlan(planUuid) : before.plan;
    const given = readLimits(dto.limits);

    const subscription = await sequelize.transaction(async (transaction) => {
      await SubscriptionService._locked(before.business_id, transaction);
      const current = await Access.findCurrent(before.business_id, { transaction });
      if (current?.uuid !== uuid) {
        throw ApiError.conflict('The subscription has just changed. Please load the page again.', 'NOT_CURRENT_SUBSCRIPTION');
      }
      const limits = given || (otherPlan ? {} : current.metadata?.limits || {});
      if (otherPlan) await Access.assertFits(current.business_id, plan, limits);

      const changes = {
        metadata: { ...(current.metadata || {}), limits },
      };
      if (dto.price_at_subscription !== undefined) changes.price_at_subscription = dto.price_at_subscription;
      else if (otherPlan) changes.price_at_subscription = plan.price ?? 0;
      if (otherPlan) {
        changes.subscription_plan_uuid = plan.uuid;
        changes.metadata.plan_change_history = [
          ...(current.metadata?.plan_change_history || []),
          { from_plan_uuid: current.subscription_plan_uuid, to_plan_uuid: plan.uuid, changed_at: new Date().toISOString(), changed_by: actor.userUuid },
        ];
      }
      const end = dto.end_date === undefined ? toDay(current.end_date) : dto.end_date;
      if (end !== toDay(current.end_date)) {
        Object.assign(changes, {
          end_date: end,
          next_billing_date: end,
          trial_ends_at: current.status === TRIALING && end ? asTimestamp(end) : null,
          grace_period_ends_at: null,
        });
        delete changes.metadata.alerts;
        if (current.status !== CANCELLED && current.status !== TRIALING) changes.status = ACTIVE;
      }
      return current.update(changes, { userId: actor.userUuid, transaction });
    });

    SubscriptionService._changed(subscription.business_id);
    await subscription.reload({ include: [{ association: 'plan', paranoid: false }] });
    if (otherPlan || dto.end_date !== undefined) {
      const until = subscription.end_date ? ` It runs until ${readable(toDay(subscription.end_date))}.` : '';
      notify(subscription.business_id, {
        type: NOTIFICATION_TYPE.SUBSCRIPTION_CHANGED,
        title: 'Subscription changed',
        message: `The subscription is now ${plan.name}.${until}`,
      });
    }
    return subscription;
  }

  /**
   * Renew after a payment outside the system (cash, cheque), or as a courtesy. Also unblocks.
   * @param {object} dto { periods?, end_date?, amount?, reference? } end_date wins over periods
   */
  static async renewSubscription(actor, uuid, dto = {}) {
    const before = await SubscriptionService._currentById(uuid);

    const subscription = await sequelize.transaction(async (transaction) => {
      await SubscriptionService._locked(before.business_id, transaction);
      const current = await Access.findCurrent(before.business_id, { transaction });
      if (current?.uuid !== uuid) {
        throw ApiError.conflict('The subscription has just changed. Please load the page again.', 'NOT_CURRENT_SUBSCRIPTION');
      }
      const next = asNext(current.plan, current.price_at_subscription);
      const period = nextPeriod(asCurrent(current), next, { periods: dto.periods || 1 });
      const end = dto.end_date || period.end;
      if (!end) throw ApiError.badRequest('This plan has no fixed period. Choose an end date.', 'END_DATE_REQUIRED');
      if (end < today() || (current.end_date && period.continues && end <= toDay(current.end_date))) {
        throw ApiError.badRequest('The new end date must be later than the current one.', 'VALIDATION_ERROR');
      }

      await current.update(
        {
          status: ACTIVE,
          start_date: period.continues ? current.start_date : period.start,
          end_date: end,
          next_billing_date: end,
          trial_ends_at: null,
          grace_period_ends_at: null,
          cancelled_at: null,
          cancellation_reason: null,
          auto_renew: true,
          metadata: freshMetadata(current.metadata),
        },
        { userId: actor.userUuid, transaction },
      );
      if (dto.amount > 0) {
        await Payment.create(
          {
            business_id: current.business_id,
            subscription_uuid: current.uuid,
            amount: dto.amount,
            payment_method: PAYMENT_METHOD.MANUAL,
            payment_provider: PAYMENT_PROVIDER.INTERNAL,
            payment_status: PAYMENT_STATUS.SUCCEEDED,
            payment_date: new Date(),
            bank_reference: dto.reference || null,
            metadata: { kind: 'recorded_by_platform', period: { from: period.start, to: end } },
            created_by: actor.userUuid,
          },
          { userId: actor.userUuid, transaction },
        );
      }
      return current;
    });
    SubscriptionService.announceRenewed(subscription);
    return subscription;
  }

  // ── Business owner ────────────────────────────────────────────────────────

  /** Stops the renewal. What is paid can be used until its last day; there is no grace period. */
  static async cancelSubscription(actor, uuid, dto = {}) {
    const found = await SubscriptionService._findById(uuid);
    ScopeService.assertBusinessInScope(actor, found.business_id);
    const subscription = await SubscriptionService._currentById(uuid);
    const { state, cancelled } = describeAccess(subscription, subscription.plan);
    if (cancelled) throw ApiError.conflict('Subscription is already cancelled', 'ALREADY_CANCELLED');
    if (state === ACCESS_STATE.BLOCKED) throw ApiError.conflict('The subscription has already ended', 'ALREADY_EXPIRED');
    if (state === ACCESS_STATE.GRACE) {
      throw ApiError.conflict('The subscription has already ended and will not be renewed without a payment', 'ALREADY_EXPIRED');
    }

    await subscription.update(
      {
        status: CANCELLED,
        cancelled_at: new Date(),
        cancellation_reason: dto.cancellation_reason || null,
        auto_renew: false,
        end_date: subscription.end_date || today(),
        metadata: freshMetadata(subscription.metadata, { before_cancel: subscription.status }),
      },
      { userId: actor.userUuid },
    );
    SubscriptionService._changed(subscription.business_id);
    const last = readable(toDay(subscription.end_date));
    notify(subscription.business_id, {
      type: NOTIFICATION_TYPE.SUBSCRIPTION_CANCELLED,
      title: 'Subscription cancelled',
      message: `The ${subscription.plan.name} subscription was cancelled. Everybody in the business can sign in until ${last}, and nobody after that.`,
      priority: 'WARNING',
      email: true,
    });
    return subscription;
  }

  /** Takes a cancellation back while the paid time is still running. Does not add any time. */
  static async resumeSubscription(actor, uuid) {
    const found = await SubscriptionService._findById(uuid);
    ScopeService.assertBusinessInScope(actor, found.business_id);
    const subscription = await SubscriptionService._currentById(uuid);
    const { state, cancelled } = describeAccess(subscription, subscription.plan);
    if (!cancelled) {
      throw ApiError.badRequest('Only a cancelled subscription can be resumed. An ended one needs a payment.', 'SUBSCRIPTION_NOT_RESUMABLE');
    }
    if (state === ACCESS_STATE.BLOCKED) {
      throw ApiError.badRequest('The subscription has ended. It needs a payment to continue.', 'SUBSCRIPTION_NOT_RESUMABLE');
    }
    const { before_cancel: previous, ...metadata } = freshMetadata(subscription.metadata);
    await subscription.update(
      {
        status: previous === TRIALING ? TRIALING : ACTIVE,
        cancelled_at: null,
        cancellation_reason: null,
        auto_renew: true,
        metadata,
      },
      { userId: actor.userUuid },
    );
    SubscriptionService._changed(subscription.business_id);
    return subscription;
  }

  // ── Reading ───────────────────────────────────────────────────────────────

  static async getSubscriptionsByBusiness(businessId, actor, filters = {}) {
    ScopeService.assertBusinessInScope(actor, businessId);
    const page = Math.max(1, parseInt(filters.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(filters.limit, 10) || 20));
    const where = { business_id: businessId };
    if (filters.status) where.status = filters.status;

    const { count, rows } = await Subscription.findAndCountAll({
      where,
      include: [{ association: 'plan', paranoid: false }],
      order: [['created_at', 'DESC']],
      limit,
      offset: (page - 1) * limit,
    });
    return {
      subscriptions: rows,
      pagination: { total: count, page, limit, pages: Math.ceil(count / limit) },
    };
  }

  /** The subscription in use, also during the grace period and after the end. */
  static async getActiveSubscription(businessId, actor) {
    ScopeService.assertBusinessInScope(actor, businessId);
    const subscription = await Access.findCurrent(businessId);
    if (!subscription) {
      throw ApiError.notFound('No subscription found for this business', 'NO_ACTIVE_SUBSCRIPTION');
    }
    return subscription;
  }

  /** State, limits and what is used of them, for the banner and the subscription page. */
  static async getSummary(businessId, actor) {
    ScopeService.assertBusinessInScope(actor, businessId);
    const [access, usage, waiting] = await Promise.all([
      Access.getAccess(businessId, { fresh: true }),
      Access.usage(businessId),
      Payment.count({ where: { business_id: businessId, review_status: 'pending_review' } }),
    ]);
    return { ...access, usage, payment_in_review: waiting > 0 };
  }

  /** Every business with its state, the most urgent first. For the platform. */
  static async listOverview() {
    const [businesses, subscriptions] = await Promise.all([
      Business.findAll({ attributes: ['uuid', 'name', 'email', 'phone'], order: [['name', 'ASC']] }),
      Subscription.findAll({
        where: { status: { [Op.ne]: SUSPENDED } },
        include: [{ association: 'plan', paranoid: false }],
      }),
    ]);
    const byBusiness = new Map();
    for (const s of subscriptions) {
      if (!byBusiness.has(s.business_id)) byBusiness.set(s.business_id, []);
      byBusiness.get(s.business_id).push(s);
    }
    const order = [ACCESS_STATE.BLOCKED, ACCESS_STATE.GRACE, ACCESS_STATE.ENDING_SOON, ACCESS_STATE.NONE, ACCESS_STATE.ACTIVE];
    return businesses
      .map((b) => ({
        business: { uuid: b.uuid, name: b.name, email: b.email, phone: b.phone },
        ...Access.summarise(Access.pickCurrent(byBusiness.get(b.uuid) || [])),
      }))
      .sort(
        (a, b) =>
          order.indexOf(a.state) - order.indexOf(b.state) ||
          (a.end_date || '9999').localeCompare(b.end_date || '9999'),
      );
  }
}

module.exports = SubscriptionService;
