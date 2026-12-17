const ApiError = require('../../../utils/ApiError');
const { planOf } = require('../../../utils/plan');

function normalizeCode(code) {
  return String(code || '')
    .trim()
    .toUpperCase();
}

function parsePermissions(req) {
  const header = req.headers['x-user-permissions'];
  if (!header) return [];
  try {
    const parsed = JSON.parse(header);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_e) {
    return [];
  }
}

function parseRoles(req) {
  const roles = req.user?.roles || [];
  if (!Array.isArray(roles)) return [];
  return roles
    .map((r) => (typeof r === 'string' ? r : r?.name || r?.key || r?.slug || r?.code || ''))
    .filter(Boolean)
    .map((r) => String(r).trim().toLowerCase());
}

function hasPermission(perms, required) {
  const set = new Set(perms.map(normalizeCode));
  return required.some((code) => set.has(normalizeCode(code)));
}

function buildActor(req) {
  const permissions = parsePermissions(req);
  const roles = parseRoles(req);
  const isSystem =
    roles.includes('system') || roles.includes('system_admin') || roles.includes('systemadmin');
  const isSuperAdmin =
    roles.includes('super_admin') || roles.includes('superadmin') || roles.includes('super-admin');
  const isBranchManager = roles.includes('branch_manager') || roles.includes('branchmanager');

  // Tenant context from auth.middleware
  const businessId = req.user?.business_id;
  const branchId = req.user?.branch_id;

  return {
    userUuid: req.user?.user_uuid,
    businessId,
    branchId,
    roles,
    permissions,
    isSystem,
    isSuperAdmin,
    isBranchManager,
    plan: planOf(req),
  };
}

function requireCodes(codes) {
  return (req, _res, next) => {
    const actor = buildActor(req);
    req.reportsActor = actor;

    if (!actor.userUuid || !actor.businessId) {
      return next(ApiError.unauthorized('Missing authentication context', 'AUTH_REQUIRED'));
    }

    // Branch managers must operate within a branch context.
    if (actor.isBranchManager && !actor.branchId) {
      return next(ApiError.forbidden('Missing branch context', 'BRANCH_REQUIRED'));
    }

    // system/super_admin bypass
    if (actor.isSystem || actor.isSuperAdmin) return next();

    if (!hasPermission(actor.permissions, codes)) {
      return next(ApiError.forbidden('Insufficient permissions', 'PERMISSION_DENIED'));
    }

    return next();
  };
}

module.exports = {
  // Codes must match the permission catalog in core-system (BACKEND:RETAIL:REPORT:*),
  // the same ones the api-gateway business-access guard enforces.
  catalog() {
    return requireCodes(['BACKEND:RETAIL:REPORT:LIST', 'BACKEND:RETAIL:REPORT:READ']);
  },
  preview() {
    // Report-specific checks are done inside service based on reportKey (defense-in-depth).
    return requireCodes(['BACKEND:RETAIL:REPORT:READ', 'BACKEND:RETAIL:REPORT:LIST']);
  },
  export() {
    return requireCodes(['BACKEND:RETAIL:REPORT:EXPORT']);
  },
};
