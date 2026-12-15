'use strict';

const { buildActorContext } = require('./rbac.middleware');
const ScopeService = require('../modules/rbac/services/scope.service');

/**
 * Business users may only act inside their own business (and, when branch-limited, their
 * own branches). The business/branch a request targets comes from the gateway-forwarded
 * x-business-id / x-branch-id headers, which the client controls — so verify them here
 * before any service trusts req.context.businessUuid / branchUuid.
 *
 * Platform actors (system / super_admin / admin) are not tenant-bound and pass through.
 */
/**
 * Session-bootstrap reads that only ever return the caller's own scope. The browser may
 * still carry the previous user's business/branch headers right after a login switch;
 * rejecting these would stop the app from ever discovering the new user's real context,
 * so the headers are ignored here instead.
 */
const SELF_SCOPED_GETS = [
  /^\/cs\/api\/v1\/me(\/|$)/,
  /^\/cs\/api\/v1\/auth(\/|$)/,
  /^\/cs\/api\/v1\/user-roles\/me$/,
  /^\/cs\/api\/v1\/users\/me(\/|$)/,
  /^\/cs\/api\/v1\/businesses\/?$/,
  /^\/cs\/api\/v1\/branches\/?$/,
];

async function enforceTenantScope(req, res, next) {
  try {
    if (!req.rbac?.userUuid) return next();
    const actor = buildActorContext(req);
    if (ScopeService.isPlatform(actor)) return next();

    // These endpoints scope by the caller (never by the headers), so just let them
    // through. (req.context is frozen by the context middleware — don't mutate it.)
    if (req.method === 'GET' && SELF_SCOPED_GETS.some((re) => re.test(req.path))) {
      return next();
    }

    const businessUuid = req.context?.businessUuid;
    const branchUuid = req.context?.branchUuid;
    if (businessUuid) ScopeService.assertBusinessInScope(actor, businessUuid);
    if (branchUuid) await ScopeService.assertBranchInScope(actor, branchUuid);
    return next();
  } catch (err) {
    return next(err);
  }
}

/** router.param handler: validate a :branchUuid route parameter against the actor's scope. */
async function branchParamInScope(req, res, next, branchUuid) {
  try {
    await ScopeService.assertBranchInScope(buildActorContext(req), branchUuid);
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { enforceTenantScope, branchParamInScope };
