'use strict';

/**
 * Per-request context via AsyncLocalStorage, so repositories can honour the caller's
 * branch scope without threading `req` through every service call.
 *
 * The gateway sends `x-branch-scope`: "all" for business-wide users (owner), or a JSON
 * array of branch uuids for branch-limited users (branch managers, branch staff).
 */

const { AsyncLocalStorage } = require('async_hooks');
const { Op } = require('sequelize');

const storage = new AsyncLocalStorage();

function parseBranchScope(header) {
  if (!header || header === 'all') return null;
  try {
    const parsed = JSON.parse(header);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : null;
  } catch (_e) {
    return null;
  }
}

/** Run the rest of the request inside a context holding its branch scope. */
function runWithRequestContext(ctx, fn) {
  return storage.run(ctx, fn);
}

/** True when the caller is the business owner (or a super admin) */
function isOwnerRequest() {
  const roles = storage.getStore()?.roles || [];
  return roles.some((r) =>
    ['owner', 'super admin', 'super_admin', 'superadmin'].includes(
      String(typeof r === 'string' ? r : r?.name || '').trim().toLowerCase(),
    ),
  );
}

/** Branch uuids the current request is limited to, or null when unrestricted. */
function currentBranchScope() {
  return storage.getStore()?.branchScope || null;
}

/**
 * `where` fragment limiting rows to the caller's branches — spread it into a query:
 *   where: { business_id, ...branchScopeWhere() }
 * Empty outside a request or for business-wide callers.
 */
function branchScopeWhere(column = 'branch_id') {
  const scope = currentBranchScope();
  return scope ? { [column]: { [Op.in]: scope } } : {};
}

module.exports = {
  parseBranchScope,
  runWithRequestContext,
  currentBranchScope,
  branchScopeWhere,
  isOwnerRequest,
};
