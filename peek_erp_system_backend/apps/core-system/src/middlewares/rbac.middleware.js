const ApiError = require('../utils/ApiError');
const RbacResolverService = require('../modules/rbac/services/rbac-resolver.service');
const SubscriptionAccess = require('../modules/subscription/services/subscriptionAccess.service');

/**
 * Middleware: loads user's active roles, role types, and effective permissions into req.rbac
 *
 * Attaches to req:
 *   req.rbac = {
 *     userUuid: string,
 *     roleUuids: string[],
 *     roleTypes: string[],
 *     highestRoleType: string,
 *     permissions: Set<string>,
 *   }
 *
 * Must run AFTER contextMiddleware (req.context.user_uuid is set via x-user-uuid header forwarded by gateway).
 */
async function loadRbacContext(req, res, next) {
  try {
    const userUuid = req.context?.user_uuid;
    // Always resolve from the DB (cached by RbacResolverService). A previous
    // fast-path built the context from the gateway-forwarded JWT roles, but left
    // roleUuids empty, so every hierarchy check (assign/revoke roles, view another
    // user's roles) failed for all users, including system and super_admin.
    req.rbac = await RbacResolverService.resolveUserContext(userUuid);
    // Somebody who signed in before the grace period ended still has a valid token for some
    // minutes. Signing out must keep working; signing in is checked by the auth service.
    if (req.rbac.businessUuid && !req.rbac.isPlatform && !req.path.startsWith('/cs/api/v1/auth/')) {
      const access = await SubscriptionAccess.getAccess(req.rbac.businessUuid);
      if (access.state === 'blocked') {
        throw ApiError.forbidden(SubscriptionAccess.blockedMessage(access), 'SUBSCRIPTION_ENDED');
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Factory: middleware that requires ALL specified permission codes.
 * system role type bypasses all permission checks.
 *
 * @param {...string} permissionCodes
 */
function normalizePermissionRequirement(permissionCodes) {
  // Backward-compatible:
  // - requirePermission('A', 'B') => all
  // - requirePermission(['A', 'B'], { mode: 'any' })
  // - requirePermission('A')
  let codes = permissionCodes;
  let mode = 'all';

  if (
    permissionCodes.length === 2 &&
    Array.isArray(permissionCodes[0]) &&
    permissionCodes[1]?.mode
  ) {
    [codes, { mode }] = permissionCodes;
    return { codes, mode };
  }

  if (permissionCodes.length === 1 && Array.isArray(permissionCodes[0])) {
    return { codes: permissionCodes[0], mode };
  }

  return { codes: permissionCodes, mode };
}

function normalizePermissionCode(code) {
  return String(code || '')
    .trim()
    .toUpperCase();
}

function buildPermissionVariants(code) {
  const normalized = normalizePermissionCode(code);
  const parts = normalized.split(':').filter(Boolean);
  if (!parts.length) return [];

  // Supports:
  // - LAYER:MODULE:RESOURCE:ACTION
  // - MODULE:RESOURCE:ACTION
  if (parts.length === 4) {
    return [normalized, parts.slice(1).join(':')];
  }
  if (parts.length === 3) {
    return [normalized];
  }
  return [normalized];
}

function requirePermission(...permissionCodes) {
  const { codes, mode } = normalizePermissionRequirement(permissionCodes);

  return (req, res, next) => {
    if (!req.rbac) return next(ApiError.unauthorized('RBAC context not loaded', 'RBAC_NOT_LOADED'));
    if (!req.rbac.userUuid)
      return next(ApiError.unauthorized('Authentication required', 'AUTH_REQUIRED'));
    if (req.rbac.highestRoleType === 'system' || req.rbac.highestRoleType === 'super_admin')
      return next(); // system and super_admin bypasses

    // Index granted codes by both forms: "LAYER:MODULE:RESOURCE:ACTION" and the legacy
    // 3-part "MODULE:RESOURCE:ACTION" some routes still require (e.g. USER:USER:LIST).
    const grantedSet = new Set();
    for (const raw of req.rbac.permissions || new Set()) {
      const code = normalizePermissionCode(raw);
      grantedSet.add(code);
      const parts = code.split(':');
      if (parts.length === 4) grantedSet.add(parts.slice(1).join(':'));
    }
    const requiredCodes = [...new Set((codes || []).filter(Boolean).map(normalizePermissionCode))];

    const hasCode = (requiredCode) => {
      const variants = buildPermissionVariants(requiredCode);
      return variants.some((variant) => grantedSet.has(variant));
    };

    const hasAccess =
      mode === 'any'
        ? requiredCodes.some((code) => hasCode(code))
        : requiredCodes.every((code) => hasCode(code));

    if (!hasAccess) {
      const missing = requiredCodes.filter((code) => !hasCode(code));
      return next(
        ApiError.forbidden(
          mode === 'any'
            ? `Insufficient permissions. Requires at least one of: ${requiredCodes.join(', ')}`
            : `Insufficient permissions. Missing: ${missing.join(', ')}`,
          'PERMISSION_DENIED',
        ),
      );
    }
    next();
  };
}

/**
 * Factory: middleware that requires at least ONE of the specified role types.
 * system role type bypasses.
 *
 * @param {...string} roleTypes
 */
function requireRoleType(...roleTypes) {
  return (req, res, next) => {
    if (!req.rbac) return next(ApiError.unauthorized('RBAC context not loaded', 'RBAC_NOT_LOADED'));
    if (!req.rbac.userUuid)
      return next(ApiError.unauthorized('Authentication required', 'AUTH_REQUIRED'));
    if (req.rbac.highestRoleType === 'system' || req.rbac.highestRoleType === 'super_admin')
      return next();

    const hasRole = roleTypes.some((rt) => req.rbac.roleTypes.includes(rt));
    if (!hasRole) {
      return next(
        ApiError.forbidden(
          `Requires one of these roles: ${roleTypes.join(', ')}. Your highest role: ${req.rbac.highestRoleType}`,
          'ROLE_REQUIRED',
        ),
      );
    }
    next();
  };
}

/**
 * Helper: builds actorContext from req for use in RBAC services.
 * Uses req.context.user_uuid (set via x-user-uuid header by the gateway).
 */
function buildActorContext(req) {
  return {
    userUuid: req.rbac?.userUuid || req.context?.user_uuid,
    roleUuids: req.rbac?.roleUuids || [],
    roleTypes: req.rbac?.roleTypes || [],
    highestRoleType: req.rbac?.highestRoleType || null,
    permissions: req.rbac?.permissions || new Set(),
    isPlatform: !!req.rbac?.isPlatform,
    businessUuid: req.rbac?.businessUuid || null,
    businessWide: !!req.rbac?.businessWide,
    branchUuids: req.rbac?.branchUuids || [],
  };
}

module.exports = {
  loadRbacContext,
  requirePermission,
  requireRoleType,
  buildActorContext,
};
