'use strict';

/**
 * What a business may use right now: whether it may work at all, how many users and branches,
 * and which parts of the system. Every check in the system asks here.
 */

const { Op } = require('sequelize');
const models = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { ACCESS_STATE, EXTRA_MODULES, SUBSCRIPTION_STATUS } = require('../constants/subscription.constants');
const { describeAccess, readable } = require('../utils/period');

const CACHE_MS = parseInt(process.env.SUBSCRIPTION_CACHE_MS || '15000', 10);
const cache = new Map(); // business -> { until, value }

const number = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

/** Limits agreed with this business win over the limits of the plan. null = no limit. */
function limitsOf(sub, plan) {
  const own = sub?.metadata?.limits || {};
  const pick = (key, fallback) => number(own[key] !== undefined ? own[key] : fallback);
  return {
    max_users: pick('max_users', plan?.max_users),
    max_branches: pick('max_branches', plan?.max_branches),
    ai_monthly_tokens: pick('ai_monthly_tokens', plan?.feature_config?.ai_monthly_tokens),
  };
}

const featuresOf = (plan) => ({
  modules: plan?.feature_config?.modules || 'all',
  reports: plan?.feature_config?.reports || 'advanced',
  support: plan?.feature_config?.support || 'standard',
});

/**
 * The subscription that counts. Waiting payments (`suspended`) and subscriptions replaced by
 * another plan do not; of the rest the one that lasts longest.
 */
function pickCurrent(subscriptions) {
  const rows = subscriptions
    .filter((s) => s.status !== SUBSCRIPTION_STATUS.SUSPENDED && !s.metadata?.replaced_by)
    .map((s) => ({ s, access: describeAccess(s, s.plan) }));
  const until = ({ access }) =>
    access.grace_ends_on || (access.state === ACCESS_STATE.BLOCKED ? '0000' : '9999');
  rows.sort(
    (a, b) => until(b).localeCompare(until(a)) || new Date(b.s.created_at) - new Date(a.s.created_at),
  );
  return rows[0]?.s || null;
}

class SubscriptionAccessService {
  static async findCurrent(businessUuid, options = {}) {
    const rows = await models.Subscription.findAll({
      where: { business_id: businessUuid, status: { [Op.ne]: SUBSCRIPTION_STATUS.SUSPENDED } },
      // A plan that is no longer sold still applies to those who have it
      include: [{ association: 'plan', paranoid: false }],
      ...options,
    });
    return pickCurrent(rows);
  }

  static summarise(sub) {
    const plan = sub?.plan || null;
    return {
      ...describeAccess(sub, plan),
      subscription_uuid: sub?.uuid || null,
      trial: sub?.status === SUBSCRIPTION_STATUS.TRIALING,
      plan: plan && {
        uuid: plan.uuid,
        name: plan.name,
        plan_type: plan.plan_type,
        billing_cycle: plan.billing_cycle,
      },
      price: sub ? Number(sub.price_at_subscription) : null,
      currency_code: sub?.currency_code || null,
      limits: limitsOf(sub, plan),
      features: featuresOf(plan),
    };
  }

  /** `fresh` skips the short cache: used where a wrong answer would let somebody in. */
  static async getAccess(businessUuid, { fresh = false } = {}) {
    const hit = cache.get(businessUuid);
    if (!fresh && hit && hit.until > Date.now()) return hit.value;
    const current = await SubscriptionAccessService.findCurrent(businessUuid);
    const value = SubscriptionAccessService.summarise(current);
    if (cache.size > 2000) cache.clear();
    cache.set(businessUuid, { value, until: Date.now() + CACHE_MS });
    return value;
  }

  static invalidate(businessUuid) {
    cache.delete(businessUuid);
  }

  static blockedMessage(access) {
    const ended = access.end_date ? ` on ${readable(access.end_date)}` : '';
    const grace = access.end_date !== access.grace_ends_on ? ' and the grace period is over' : '';
    return `The subscription of your business ended${ended}${grace}. Please contact PeekERP to renew it.`;
  }

  /** Refuses everybody of a business whose grace period is over. Platform staff have no business. */
  static async assertMaySignIn(user) {
    if (!user?.business_uuid) return;
    const access = await SubscriptionAccessService.getAccess(user.business_uuid, { fresh: true });
    if (access.state === ACCESS_STATE.BLOCKED) {
      throw ApiError.forbidden(SubscriptionAccessService.blockedMessage(access), 'SUBSCRIPTION_ENDED');
    }
  }

  /** Names of the modules the plan does not include. */
  static lockedModules(access) {
    return access.features.modules === 'core' ? Object.keys(EXTRA_MODULES) : [];
  }

  /** The permissions without those of modules the plan does not include. */
  static allowedPermissions(access, permissions) {
    const locked = SubscriptionAccessService.lockedModules(access).flatMap((name) => EXTRA_MODULES[name]);
    return [...permissions].filter(
      (code) => !locked.some((prefix) => String(code).toUpperCase().startsWith(prefix)),
    );
  }

  // ── Limits ────────────────────────────────────────────────────────────────

  static async usage(businessUuid) {
    const [users, branches] = await Promise.all([
      models.User.count({
        where: { business_uuid: businessUuid, is_deleted: false, status: 'active' },
      }),
      models.Branch.count({ where: { business_uuid: businessUuid, status: 'active' } }),
    ]);
    return { users, branches };
  }

  static async _assertRoom(businessUuid, limit, used, nouns) {
    if (!businessUuid) return;
    const access = await SubscriptionAccessService.getAccess(businessUuid, { fresh: true });
    const max = access.limits[limit];
    if (max === null) return;
    const have = (await SubscriptionAccessService.usage(businessUuid))[used];
    if (have < max) return;
    throw ApiError.forbidden(
      `The ${access.plan.name} plan includes ${max} ${nouns[max === 1 ? 0 : 1]}, and all are in use. Choose a larger plan to add more.`,
      'PLAN_LIMIT_REACHED',
    );
  }

  static assertRoomForUser(businessUuid) {
    return SubscriptionAccessService._assertRoom(businessUuid, 'max_users', 'users', [
      'active user',
      'active users',
    ]);
  }

  static assertRoomForBranch(businessUuid) {
    return SubscriptionAccessService._assertRoom(businessUuid, 'max_branches', 'branches', [
      'active branch',
      'active branches',
    ]);
  }

  /** Before changing to another plan: what the business has must fit in it. */
  static async assertFits(businessUuid, plan, ownLimits = {}) {
    const limits = limitsOf({ metadata: { limits: ownLimits } }, plan);
    const have = await SubscriptionAccessService.usage(businessUuid);
    const over = [
      limits.max_users !== null &&
        have.users > limits.max_users &&
        `${have.users} active users (${limits.max_users} included)`,
      limits.max_branches !== null &&
        have.branches > limits.max_branches &&
        `${have.branches} active branches (${limits.max_branches} included)`,
    ].filter(Boolean);
    if (over.length) {
      throw ApiError.conflict(
        `The ${plan.name} plan is too small: the business has ${over.join(' and ')}. Deactivate what is not needed, or choose a larger plan.`,
        'PLAN_TOO_SMALL',
      );
    }
  }
}

module.exports = SubscriptionAccessService;
module.exports.pickCurrent = pickCurrent;
