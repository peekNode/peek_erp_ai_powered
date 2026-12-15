'use strict';

/**
 * Single source of truth for built-in role permissions and platform-only codes.
 *
 * Role model:
 *  - system         bootstrap account; only exists to create the super admin.
 *  - super_admin    platform: settings, permissions, roles, access control, subscriptions.
 *                   NOT business operations (sales, stock, finance, …).
 *  - admin          platform helper: same platform powers, below super_admin.
 *  - owner          full control of their own business + all its branches; may grant/revoke
 *                   staff permissions but cannot define settings/permissions/subscriptions.
 *  - branch_manager full control of their own branch; cannot control the owner.
 *  - custom         per-business roles that act only on the permissions they're given.
 *
 * Patterns: a value ending in ':' is a prefix, anything else is an exact code.
 */

const matches = (code, pattern) =>
  pattern.endsWith(':') ? code.startsWith(pattern) : code === pattern;
const matchesAny = (code, patterns) => patterns.some((p) => matches(code, p));

const PLATFORM_ROLE_TYPES = ['system', 'super_admin', 'admin'];

/** Codes that define the platform itself — never held or granted below admin. */
const PLATFORM_ONLY = [
  'BACKEND:ADMINISTRATION:PERMISSION:CREATE',
  'BACKEND:ADMINISTRATION:PERMISSION:UPDATE',
  'BACKEND:ADMINISTRATION:PERMISSION:DELETE',
  'BACKEND:ADMINISTRATION:ROLE_PERMISSION:CREATE',
  'BACKEND:ADMINISTRATION:ROLE_PERMISSION:UPDATE',
  'BACKEND:ADMINISTRATION:ROLE_PERMISSION:DELETE',
  'BACKEND:ADMINISTRATION:SETTINGS:CREATE',
  'BACKEND:ADMINISTRATION:SETTINGS:DELETE',
  'BACKEND:SETTINGS:CATEGORY:CREATE',
  'BACKEND:SETTINGS:CATEGORY:UPDATE',
  'BACKEND:SETTINGS:CATEGORY:DELETE',
  'BACKEND:SETTINGS:DEFINITION:CREATE',
  'BACKEND:SETTINGS:DEFINITION:UPDATE',
  'BACKEND:SETTINGS:DEFINITION:DELETE',
  'BACKEND:ADMINISTRATION:SUBSCRIPTION:CREATE',
  'BACKEND:ADMINISTRATION:SUBSCRIPTION:UPDATE',
  'BACKEND:ADMINISTRATION:SUBSCRIPTION:DELETE',
  'BACKEND:ADMINISTRATION:BUSINESS:CREATE',
  'BACKEND:ADMINISTRATION:BUSINESS:DELETE',
  'BACKEND:SECURITY:SESSION:',
  'BACKEND:SECURITY:TOKEN:',
  'BACKEND:SECURITY:AUDIT_LOG:CREATE',
  'BACKEND:SECURITY:AUDIT_LOG:UPDATE',
  'BACKEND:SECURITY:AUDIT_LOG:DELETE',
];

/** Business-operation code prefixes (served by core-business) — platform roles never get these. */
const BUSINESS_OPERATION_PREFIXES = [
  'BACKEND:RETAIL:',
  'BACKEND:FINANCE:',
  'BACKEND:CRM:',
  'BACKEND:OVERVIEW:',
  'BACKEND:AI:',
];

const PLATFORM_PERMISSIONS = {
  include: [
    'BACKEND:ADMINISTRATION:',
    'BACKEND:SECURITY:',
    'BACKEND:SETTINGS:',
    'BACKEND:USER:',
    'BACKEND:USER_ROLE:',
    'FRONTEND:UI:MENU:SETTINGS',
  ],
  exclude: [],
};

const ROLE_MATRIX = {
  // system keeps everything; it is only ever used to bootstrap the super admin.
  system: { include: ['BACKEND:', 'FRONTEND:'], exclude: [] },
  super_admin: PLATFORM_PERMISSIONS,
  admin: PLATFORM_PERMISSIONS,
  owner: {
    include: [
      'BACKEND:ADMINISTRATION:',
      'BACKEND:RETAIL:',
      'BACKEND:FINANCE:',
      'BACKEND:CRM:',
      'BACKEND:OVERVIEW:',
      'BACKEND:AI:',
      'BACKEND:SETTINGS:',
      'BACKEND:USER:',
      'BACKEND:USER_ROLE:',
      'BACKEND:SECURITY:AUDIT_LOG:LIST',
      'BACKEND:SECURITY:AUDIT_LOG:READ',
      'FRONTEND:UI:',
    ],
    exclude: PLATFORM_ONLY,
  },
  branch_manager: {
    include: [
      'BACKEND:RETAIL:',
      'BACKEND:CRM:',
      'BACKEND:FINANCE:',
      'BACKEND:OVERVIEW:',
      'BACKEND:AI:ASSISTANT:',
      'BACKEND:AI:ACTION:',
      // staff + custom roles of their branch
      'BACKEND:ADMINISTRATION:USER:LIST',
      'BACKEND:ADMINISTRATION:USER:READ',
      'BACKEND:ADMINISTRATION:USER:CREATE',
      'BACKEND:ADMINISTRATION:USER:UPDATE',
      'BACKEND:USER:USER:LIST',
      'BACKEND:USER:USER:READ',
      'BACKEND:USER:USER:CREATE',
      'BACKEND:USER:USER:UPDATE',
      'BACKEND:ADMINISTRATION:USER_ROLE:ASSIGN',
      'BACKEND:ADMINISTRATION:USER_ROLE:REVOKE',
      'BACKEND:ADMINISTRATION:USER_ROLE:LIST',
      'BACKEND:ADMINISTRATION:USER_ROLE:READ',
      'BACKEND:USER_ROLE:USER_ROLE:',
      'BACKEND:ADMINISTRATION:ROLE:',
      'BACKEND:ADMINISTRATION:ROLE_PERMISSION:ASSIGN',
      'BACKEND:ADMINISTRATION:ROLE_PERMISSION:REVOKE',
      'BACKEND:ADMINISTRATION:ROLE_PERMISSION:LIST',
      'BACKEND:ADMINISTRATION:ROLE_PERMISSION:READ',
      'BACKEND:ADMINISTRATION:PERMISSION:LIST',
      'BACKEND:ADMINISTRATION:PERMISSION:READ',
      // their branch + read-only business context
      'BACKEND:ADMINISTRATION:BRANCH:LIST',
      'BACKEND:ADMINISTRATION:BRANCH:READ',
      'BACKEND:ADMINISTRATION:BRANCH:UPDATE',
      'BACKEND:ADMINISTRATION:BUSINESS:LIST',
      'BACKEND:ADMINISTRATION:BUSINESS:READ',
      'BACKEND:ADMINISTRATION:SETTINGS:LIST',
      'BACKEND:ADMINISTRATION:SETTINGS:READ',
      'BACKEND:SETTINGS:BRANCH:',
      'BACKEND:SETTINGS:USER:',
      'BACKEND:SETTINGS:VALUE:',
      'BACKEND:SETTINGS:CATEGORY:READ',
      'BACKEND:SETTINGS:DEFINITION:READ',
      'FRONTEND:UI:',
    ],
    exclude: PLATFORM_ONLY,
  },
};

/** Default permissions for the demo "Cashier" custom role (POS only). */
const CASHIER_PERMISSIONS = [
  'BACKEND:RETAIL:SALES:CREATE',
  'BACKEND:RETAIL:SALES:READ',
  'BACKEND:RETAIL:SALES:LIST',
  'BACKEND:RETAIL:SALES:UPDATE',
  'BACKEND:RETAIL:PRODUCT:READ',
  'BACKEND:RETAIL:PRODUCT:LIST',
  'BACKEND:RETAIL:BRAND:LIST',
  'BACKEND:RETAIL:CATEGORY:LIST',
  'BACKEND:RETAIL:CURRENT_STOCK:READ',
  'BACKEND:RETAIL:CURRENT_STOCK:LIST',
  'BACKEND:RETAIL:INSTALLMENT:CREATE',
  'BACKEND:RETAIL:INSTALLMENT:READ',
  'BACKEND:RETAIL:INSTALLMENT:LIST',
  'BACKEND:RETAIL:CUSTOMER_DISPLAY:READ',
  'BACKEND:CRM:CUSTOMER:CREATE',
  'BACKEND:CRM:CUSTOMER:READ',
  'BACKEND:CRM:CUSTOMER:LIST',
  'BACKEND:FINANCE:ACCOUNT:LIST',
  'BACKEND:SETTINGS:VALUE:READ',
  'FRONTEND:UI:MENU:POS',
  'FRONTEND:UI:MENU:DASHBOARD',
  'FRONTEND:UI:SALES:POS',
  'FRONTEND:UI:SALES:MENU_VIEW',
  'FRONTEND:UI:STOCK:MENU_VIEW',
  'FRONTEND:UI:STOCK:PAGE_LIST',
  'FRONTEND:UI:CUSTOMER:MENU_VIEW',
  'FRONTEND:UI:CUSTOMER:PAGE_LIST',
];

/** Resolve the permission codes a built-in role type should hold, from all known codes. */
function codesForRoleType(roleType, allCodes) {
  const rule = ROLE_MATRIX[roleType];
  if (!rule) return [];
  return allCodes.filter(
    (code) => matchesAny(code, rule.include) && !matchesAny(code, rule.exclude),
  );
}

const isPlatformOnly = (code) => matchesAny(String(code).toUpperCase(), PLATFORM_ONLY);
const isBusinessOperation = (code) =>
  matchesAny(String(code).toUpperCase(), BUSINESS_OPERATION_PREFIXES);
const isPlatformRoleType = (roleType) => PLATFORM_ROLE_TYPES.includes(roleType);

module.exports = {
  ROLE_MATRIX,
  PLATFORM_ONLY,
  PLATFORM_ROLE_TYPES,
  BUSINESS_OPERATION_PREFIXES,
  CASHIER_PERMISSIONS,
  codesForRoleType,
  isPlatformOnly,
  isBusinessOperation,
  isPlatformRoleType,
};
