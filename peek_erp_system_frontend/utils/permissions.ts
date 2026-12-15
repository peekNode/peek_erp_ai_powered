import { normalizePermissionKey } from './permissionKey';

export type RoleType =
  | 'SYSTEM'
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'OWNER'
  | 'BRANCH_MANAGER'
  | 'STAFF'
  | string;

export interface AccessContext {
  role?: RoleType;
  roles?: string[];
  businessId?: string | null;
  branchId?: string | null;
  strictTenant?: boolean;
  bypassRoles?: string[];
}

export interface PermissionCheckOptions {
  logDenied?: boolean;
}

interface RoutePolicy {
  pattern: RegExp;
  anyPermissions?: string[];
  allPermissions?: string[];
}

export interface PermissionGroup {
  module: string;
  permissions: string[];
}

const ROUTE_POLICIES: RoutePolicy[] = [
  {
    pattern: /^\/intelligence(?:\/.*)?$/,
    anyPermissions: ['BACKEND:AI:ASSISTANT:READ'],
  },
  {
    pattern: /^\/analytics(?:\/.*)?$/,
    anyPermissions: [
      'BACKEND:OVERVIEW:DAILY_ANALYTICS:READ',
      'BACKEND:OVERVIEW:DAILY_ANALYTICS:LIST',
    ],
  },
  {
    pattern: /^\/reports(?:\/.*)?$/,
    anyPermissions: ['BACKEND:RETAIL:REPORT:READ', 'BACKEND:RETAIL:REPORT:LIST'],
  },
  {
    pattern: /^\/sales\/(create|new)(?:\/.*)?$/,
    anyPermissions: ['BACKEND:RETAIL:SALES:CREATE'],
  },
  {
    pattern: /^\/sales(?:\/.*)?$/,
    anyPermissions: [
      'BACKEND:RETAIL:SALES:READ',
      'BACKEND:RETAIL:SALES:LIST',
      'BACKEND:RETAIL:SALES:CREATE',
    ],
  },
  {
    pattern: /^\/products\/(create|new)(?:\/.*)?$/,
    anyPermissions: ['BACKEND:RETAIL:PRODUCT:CREATE'],
  },
  {
    pattern: /^\/products(?:\/.*)?$/,
    anyPermissions: ['BACKEND:RETAIL:PRODUCT:READ', 'BACKEND:RETAIL:PRODUCT:LIST'],
  },
  {
    pattern: /^\/inventory(?:\/.*)?$/,
    anyPermissions: ['BACKEND:RETAIL:CURRENT_STOCK:READ', 'BACKEND:RETAIL:CURRENT_STOCK:LIST'],
  },
  {
    pattern: /^\/purchases(?:\/.*)?$/,
    anyPermissions: ['BACKEND:RETAIL:PURCHASE:READ', 'BACKEND:RETAIL:PURCHASE:LIST'],
  },
  {
    pattern: /^\/installments(?:\/.*)?$/,
    anyPermissions: ['BACKEND:RETAIL:INSTALLMENT:READ', 'BACKEND:RETAIL:INSTALLMENT:LIST'],
  },
  {
    pattern: /^\/finance(?:\/.*)?$/,
    anyPermissions: ['BACKEND:FINANCE:CASH_TRANSACTION:READ', 'BACKEND:FINANCE:BANK_TRANSACTION:READ'],
  },
  {
    pattern: /^\/customers(?:\/.*)?$/,
    anyPermissions: ['BACKEND:CRM:CUSTOMER:READ', 'BACKEND:CRM:CUSTOMER:LIST'],
  },
  {
    pattern: /^\/suppliers(?:\/.*)?$/,
    anyPermissions: ['BACKEND:CRM:SUPPLIER:READ', 'BACKEND:CRM:SUPPLIER:LIST'],
  },
  {
    pattern: /^\/businesses\/(create|new)(?:\/.*)?$/,
    anyPermissions: ['BACKEND:ADMINISTRATION:BUSINESS:CREATE'],
  },
  {
    pattern: /^\/branches\/(create|new)(?:\/.*)?$/,
    anyPermissions: ['BACKEND:ADMINISTRATION:BRANCH:CREATE'],
  },
  {
    pattern: /^\/(businesses|branches)(?:\/.*)?$/,
    anyPermissions: ['BACKEND:ADMINISTRATION:BUSINESS:LIST', 'BACKEND:ADMINISTRATION:BRANCH:LIST'],
  },
  {
    pattern: /^\/users\/(create|new)(?:\/.*)?$/,
    anyPermissions: ['BACKEND:ADMINISTRATION:USER:CREATE'],
  },
  {
    pattern: /^\/users(?:\/.*)?$/,
    anyPermissions: ['BACKEND:ADMINISTRATION:USER:LIST', 'BACKEND:ADMINISTRATION:USER:READ'],
  },
  {
    pattern: /^\/roles\/(create|new)(?:\/.*)?$/,
    anyPermissions: ['BACKEND:ADMINISTRATION:ROLE:CREATE'],
  },
  {
    pattern: /^\/roles(?:\/.*)?$/,
    anyPermissions: ['BACKEND:ADMINISTRATION:ROLE_PERMISSION:LIST', 'BACKEND:ADMINISTRATION:ROLE:READ'],
  },
  {
    pattern: /^\/permissions(?:\/.*)?$/,
    anyPermissions: ['BACKEND:ADMINISTRATION:PERMISSION:LIST'],
  },
  {
    pattern: /^\/settings(?:\/.*)?$/,
    anyPermissions: ['BACKEND:ADMINISTRATION:SETTINGS:LIST', 'BACKEND:ADMINISTRATION:SETTINGS:READ'],
  },
];


function normalizeRole(role?: string): string {
  return (role || '').trim().toUpperCase();
}

function normalizePermission(permission: string): string {
  return normalizePermissionKey(permission);
}

/** Platform roles (system / super admin / admin) run the system, never business operations. */
const PLATFORM_ROLES = ['SYSTEM', 'SUPER_ADMIN', 'ADMIN'];

export function isPlatformRole(context?: AccessContext): boolean {
  const roles = (context?.roles || []).map((role) => normalizeRole(role));
  return roles.some((role) => PLATFORM_ROLES.includes(role));
}

// Resources served by core-business (sales, stock, finance, CRM, analytics, …)
const BUSINESS_RESOURCES = new Set([
  'sales', 'product', 'brand', 'category', 'current_stock', 'stock_movement', 'purchase',
  'installment', 'report', 'customer', 'supplier', 'cash_transaction', 'bank_transaction',
  'expense', 'ledger', 'account', 'daily_analytics', 'dashboard', 'customer_display',
]);
const BUSINESS_UI = new Set(['sales', 'stock', 'product', 'purchase', 'finance', 'customer', 'supplier', 'reports']);
const BUSINESS_ROUTES = /^\/(sales|products|inventory|purchases|installments|finance|customers|suppliers|analytics|reports|intelligence)(?:\/.*)?$/;

export function isBusinessOperationPermission(permission: string): boolean {
  const parts = normalizePermission(permission).split(':').filter(Boolean);
  if (parts.length === 4) {
    if (parts[0] === 'frontend') {
      return parts[1] === 'ui' && (BUSINESS_UI.has(parts[2]) || (parts[2] === 'menu' && parts[3] !== 'settings'));
    }
    return ['retail', 'finance', 'crm', 'overview', 'ai'].includes(parts[1]);
  }
  if (parts.length === 3) return BUSINESS_RESOURCES.has(parts[1]);
  return false;
}

export function isBusinessRoute(pathname: string): boolean {
  return BUSINESS_ROUTES.test(pathname);
}

/**
 * Index granted codes under every form the UI asks for: the full code
 * (backend:retail:sales:read), the 3-part form (retail:sales:read) and the legacy
 * resource form used across the UI (sales:sales:read).
 */
function expandGranted(userPermissions: string[]): Set<string> {
  const set = new Set<string>();
  for (const raw of userPermissions) {
    const code = normalizePermission(raw);
    set.add(code);
    const parts = code.split(':');
    if (parts.length === 4) {
      set.add(parts.slice(1).join(':'));
      set.add(`${parts[2]}:${parts[2]}:${parts[3]}`);
    }
  }
  return set;
}

function isBypassRole(context?: AccessContext): boolean {
  const roles = (context?.roles || []).map((role) => normalizeRole(role));
  const bypassRoles = (context?.bypassRoles || ['SUPER_ADMIN', 'SYSTEM']).map((role) =>
    normalizeRole(role),
  );
  return roles.some((role) => bypassRoles.includes(role));
}

function permissionVariants(permission: string): string[] {
  const normalized = normalizePermission(permission);
  const parts = normalized.split(':').filter(Boolean);
  if (parts.length === 4) {
    return [normalized, parts.slice(1).join(':')];
  }
  if (parts.length === 3) {
    return [normalized];
  }
  return [normalized];
}

function resolvePrimaryRole(context?: AccessContext): string {
  const direct = normalizeRole(context?.role);
  if (direct) return direct;
  const fromRoles = context?.roles?.[0];
  return normalizeRole(fromRoles);
}

/**
 * Checks if a user has a specific permission string with policy-aware RBAC rules.
 */
export function hasPermission(
  userPermissions: string[] | undefined,
  requiredPermission: string,
  context?: AccessContext,
  options?: PermissionCheckOptions,
): boolean {
  if (!requiredPermission) return true;
  if (isBypassRole(context)) return !isBusinessOperationPermission(requiredPermission);
  if (!userPermissions || userPermissions.length === 0) return false;

  const normalizedRequired = normalizePermission(requiredPermission);

  const normalizedPermissions = expandGranted(userPermissions);
  if (normalizedPermissions.has('*') || normalizedPermissions.has('all')) {
    return true;
  }

  const allowed = permissionVariants(normalizedRequired).some((code) => normalizedPermissions.has(code));
  if (!allowed && options?.logDenied) {
    console.warn('[RBAC] Permission denied', {
      permission: normalizedRequired,
      role: resolvePrimaryRole(context),
    });
  }

  return allowed;
}

/**
 * Checks if a user's role meets a minimum hierarchy level.
 */
export function hasRequiredRole(userRole: string | undefined, minimumRole: string): boolean {
  const ROLE_HIERARCHY = ['STAFF', 'BRANCH_MANAGER', 'OWNER', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM'];
  const current = normalizeRole(userRole);
  const minimum = normalizeRole(minimumRole);

  const userRoleLevel = ROLE_HIERARCHY.indexOf(current);
  const requiredRoleLevel = ROLE_HIERARCHY.indexOf(minimum);

  if (userRoleLevel === -1 || requiredRoleLevel === -1) return false;
  return userRoleLevel >= requiredRoleLevel;
}

/**
 * Checks if all required permissions are present.
 */
export function hasAllPermissions(
  userPermissions: string[] | undefined,
  requiredPermissions: string[],
  context?: AccessContext,
  options?: PermissionCheckOptions,
): boolean {
  if (!requiredPermissions.length) return true;
  return requiredPermissions.every((permission) =>
    hasPermission(userPermissions, permission, context, options),
  );
}

/**
 * Checks if at least one required permission is present.
 */
export function hasAnyPermission(
  userPermissions: string[] | undefined,
  requiredPermissions: string[],
  context?: AccessContext,
  options?: PermissionCheckOptions,
): boolean {
  if (!requiredPermissions.length) return true;
  return requiredPermissions.some((permission) =>
    hasPermission(userPermissions, permission, context, options),
  );
}

/**
 * Route-level access policy check.
 */
export function canAccessRoute(
  pathname: string,
  userPermissions: string[] | undefined,
  context?: AccessContext,
): boolean {
  if (isPlatformRole(context) && isBusinessRoute(pathname)) return false;
  // Requests from the public website concern only the people who run the platform
  if (/^\/requests(?:\/.*)?$/.test(pathname)) return isPlatformRole(context);
  if (isBypassRole(context)) return true;
  const matchedPolicy = ROUTE_POLICIES.find((policy) => policy.pattern.test(pathname));
  if (!matchedPolicy) {
    return true;
  }

  if (matchedPolicy.allPermissions?.length) {
    return hasAllPermissions(userPermissions, matchedPolicy.allPermissions, context);
  }

  if (matchedPolicy.anyPermissions?.length) {
    return hasAnyPermission(userPermissions, matchedPolicy.anyPermissions, context);
  }

  return true;
}

/**
 * Groups permissions by module name for permission matrix rendering.
 */
export function getPermissionGroups(permissions: string[] | undefined): PermissionGroup[] {
  if (!permissions?.length) return [];

  const grouped = new Map<string, string[]>();
  permissions.forEach((permission) => {
    const normalized = normalizePermission(permission);
    const moduleName = normalized.split(':')[0] || 'MISC';

    if (!grouped.has(moduleName)) {
      grouped.set(moduleName, []);
    }

    grouped.get(moduleName)?.push(normalized);
  });

  return Array.from(grouped.entries())
    .map(([module, perms]) => ({
      module,
      permissions: Array.from(new Set(perms)).sort(),
    }))
    .sort((a, b) => a.module.localeCompare(b.module));
}
