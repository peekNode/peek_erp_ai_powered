'use strict';

/**
 * Internal access check (gateway-secret only, no JWT).
 *
 * The API gateway calls this before proxying any business-operation request to
 * core-business, which trusts the forwarded x-business-id / x-branch-id headers.
 *
 * GET /cs/internal/access?user_uuid=&business_uuid=&branch_uuid=
 *  → { allowed, code, message, is_platform, business_wide, branch_uuids, permissions, plan }
 *    `permissions` are only those the plan includes; `plan.locked_permissions` the others
 */

const express = require('express');
const { User, Branch } = require('../../../models');
const ApiResponse = require('../../../utils/ApiResponse');
const RbacResolverService = require('../services/rbac-resolver.service');
const SubscriptionAccess = require('../../subscription/services/subscriptionAccess.service');

const router = express.Router();

const deny = (res, code, message, extra = {}) =>
  res.json(ApiResponse.success({ allowed: false, code, message, ...extra }, message));

router.get('/', async (req, res, next) => {
  try {
    const { user_uuid: userUuid, business_uuid: businessUuid, branch_uuid: branchUuid } =
      req.query;
    if (!userUuid) return deny(res, 'AUTH_REQUIRED', 'Authentication required');

    const user = await User.findOne({
      where: { uuid: userUuid, is_deleted: false },
      attributes: ['uuid', 'status', 'business_uuid', 'account_type'],
    });
    if (!user || user.status !== 'active') {
      return deny(res, 'USER_INACTIVE', 'Your account is not active');
    }

    const ctx = await RbacResolverService.resolveUserContext(userUuid);
    const base = {
      is_platform: !!ctx.isPlatform,
      business_wide: !!ctx.businessWide,
      branch_uuids: ctx.branchUuids || [],
      permissions: [...(ctx.permissions || [])],
    };

    if (ctx.isPlatform) {
      return deny(
        res,
        'PLATFORM_NO_BUSINESS_OPS',
        'Platform accounts manage the system, not business operations. Sign in as a business user.',
        base,
      );
    }
    if (!ctx.businessUuid) {
      return deny(res, 'NO_BUSINESS_SCOPE', 'Your account is not linked to a business', base);
    }
    if (!businessUuid || businessUuid !== ctx.businessUuid) {
      return deny(res, 'BUSINESS_OUT_OF_SCOPE', 'This business is outside your access', base);
    }

    const access = await SubscriptionAccess.getAccess(businessUuid);
    if (access.state === 'blocked') {
      return deny(res, 'SUBSCRIPTION_ENDED', SubscriptionAccess.blockedMessage(access), base);
    }
    if (access.state === 'none') {
      return deny(res, 'SUBSCRIPTION_REQUIRED', 'Active subscription required', base);
    }
    const all = base.permissions;
    base.permissions = SubscriptionAccess.allowedPermissions(access, all);
    const kept = new Set(base.permissions);
    base.plan = {
      name: access.plan?.name || null,
      reports: access.features.reports,
      ai_monthly_tokens: access.limits.ai_monthly_tokens,
      locked_modules: SubscriptionAccess.lockedModules(access),
      locked_permissions: all.filter((code) => !kept.has(code)),
    };

    if (branchUuid) {
      const branch = await Branch.findByPk(branchUuid, { attributes: ['business_uuid'] });
      if (!branch || branch.business_uuid !== businessUuid) {
        return deny(res, 'BRANCH_OUT_OF_SCOPE', 'This branch is not part of your business', base);
      }
      if (!ctx.businessWide && !ctx.branchUuids.includes(branchUuid)) {
        return deny(res, 'BRANCH_OUT_OF_SCOPE', 'This branch is outside your access', base);
      }
    }

    if (!ctx.businessWide && !ctx.branchUuids.length) {
      return deny(res, 'NO_BRANCH_SCOPE', 'You have no role in any branch of this business', base);
    }

    return res.json(ApiResponse.success({ allowed: true, ...base }, 'Access granted'));
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
