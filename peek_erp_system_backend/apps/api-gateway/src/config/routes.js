// Service targets come from env (docker sets service hostnames); defaults keep local dev unchanged.
const CORE_SYSTEM_URL = process.env.CORE_SYSTEM_URL || 'http://localhost:7001';
const CORE_BUSINESS_URL = process.env.CORE_BUSINESS_URL || 'http://localhost:7002';
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:7003';

module.exports = [
  /**
   * =========================
   * AUTH ROUTES (PUBLIC)
   * =========================
   */
  {
    path: '/api/v1/auth/login',
    method: 'post',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/register',
    method: 'post',
    public: true,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/logout',
    method: 'post',
    public: false,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/logout-all',
    method: 'post',
    public: false,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/change-password',
    method: 'post',
    public: false,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/forgot-password',
    method: 'post',
    public: true,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/reset-password',
    method: 'post',
    public: true,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/set-pin',
    method: 'post',
    public: false,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/change-pin',
    method: 'post',
    public: false,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/verify-pin',
    method: 'post',
    public: false,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/2fa/enable',
    method: 'post',
    public: false,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/2fa/verify',
    method: 'post',
    public: false,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/2fa/disable',
    method: 'post',
    public: false,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/2fa/login',
    method: 'post',
    public: true,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/auth/refresh-token',
    method: 'post',
    public: true,

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1/auth/refresh-token': '/cs/api/v1/auth/refresh' },
    },
  },

  {
    path: '/api/v1/auth/me',
    method: 'get',
    public: false, // Protected route

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/me/permissions',
    method: 'get',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1/me/permissions': '/cs/api/v1/me/permissions' },
    },
  },

  /**
   * =========================
   * USER ROUTES
   * =========================
   */
  {
    path: '/api/v1/users',
    method: 'post',

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  {
    path: '/api/v1/users',
    method: 'get',

    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  /**
   * =========================
   * BUSINESS ROUTES
   * =========================
   */
  {
    path: '/api/v1/business',
    method: 'post',

    proxy: {
      target: CORE_BUSINESS_URL,
      pathRewrite: { '^/api/v1': '/cb/api/v1' },
    },
  },

  /**
   * =========================
   * PEEK INTELLIGENCE (AI) ROUTES
   * =========================
   */
  ...[
    ['post', '/api/v1/ai/chat', { windowMs: 60 * 1000, max: 20 }],
    ['get', '/api/v1/ai/status'],
    ['patch', '/api/v1/ai/preferences'],
    ['get', '/api/v1/ai/insights'],
    ['get', '/api/v1/ai/usage'],
    ['get', '/api/v1/ai/provider'],
    ['post', '/api/v1/ai/explain', { windowMs: 60 * 1000, max: 40 }],
    ['get', '/api/v1/ai/guide'],
    ['get', '/api/v1/ai/inventory-plan'],
    ['put', '/api/v1/ai/provider'],
    ['get', '/api/v1/ai/conversations'],
    ['get', '/api/v1/ai/conversations/:id'],
    ['delete', '/api/v1/ai/conversations/:id'],
    ['post', '/api/v1/ai/messages/:id/feedback'],
    ['post', '/api/v1/ai/recommendations/:id/feedback'],
    ['get', '/api/v1/ai/actions'],
    ['post', '/api/v1/ai/actions'],
    ['post', '/api/v1/ai/actions/:id/approve'],
    ['post', '/api/v1/ai/actions/:id/reject'],
  ].map(([method, path, rateLimit]) => ({
    path,
    method,
    rateLimit,
    proxy: {
      target: CORE_BUSINESS_URL,
      pathRewrite: { '^/api/v1': '/cb/api/v1' },
    },
  })),

  /**
   * =========================
   * ANALYTICS ROUTES
   * =========================
   */
  {
    path: '/api/v1/analytics/dashboard',
    method: 'get',
    proxy: {
      target: CORE_BUSINESS_URL,
      pathRewrite: { '^/api/v1': '/cb/api/v1' },
    },
  },
  {
    path: '/api/v1/analytics/revenue',
    method: 'get',
    proxy: {
      target: CORE_BUSINESS_URL,
      pathRewrite: { '^/api/v1': '/cb/api/v1' },
    },
  },
  {
    path: '/api/v1/analytics/branches',
    method: 'get',
    proxy: {
      target: CORE_BUSINESS_URL,
      pathRewrite: { '^/api/v1': '/cb/api/v1' },
    },
  },
  {
    path: '/api/v1/analytics/top-products',
    method: 'get',
    proxy: {
      target: CORE_BUSINESS_URL,
      pathRewrite: { '^/api/v1': '/cb/api/v1' },
    },
  },

  {
    path: /^\/api\/v1\/(products|inventory|sales|purchases|finance|customers|suppliers|analytics|installments|contracts|reports)(?:\/.*)?$/,
    method: 'all',
    proxy: {
      target: CORE_BUSINESS_URL,
      pathRewrite: { '^/api/v1': '/cb/api/v1' },
    },
  },

  /**
   * =========================
   * EVENT-ONLY ROUTE (ASYNC)
   * =========================
   */
  {
    path: '/api/v1/notifications',
    method: 'post',

    event: {
      name: 'notification.send',
    },
  },

  /**
   * =========================
   * NOTIFICATION ROUTES (PROXIED)
   * =========================
   */
  {
    path: '/api/v1/notifications/my',
    method: 'get',
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
    },
  },
  {
    path: '/api/v1/notifications/read-all',
    method: 'patch',
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
    },
  },
  {
    path: '/api/v1/notifications/:id/read',
    method: 'patch',
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
    },
  },
  {
    path: '/api/v1/notifications/events',
    method: 'post',
    roles: ['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER', 'SYSTEM'],
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
    },
  },
  {
    path: '/api/v1/notifications/events/:id',
    method: 'get',
    roles: ['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER', 'SYSTEM'],
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
    },
  },
  {
    path: '/api/v1/notifications/send',
    method: 'post',
    roles: ['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER', 'SYSTEM'],
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
    },
  },
  {
    path: '/api/v1/notifications/send/sms',

    method: 'post',
    roles: ['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER', 'SYSTEM'],
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
    },
  },
  {
    path: '/api/v1/notifications/send/email',
    method: 'post',
    roles: ['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER', 'SYSTEM'],
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
    },
  },
  {
    path: '/api/v1/notifications/send/push',
    method: 'post',
    roles: ['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER', 'SYSTEM'],
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
    },
  },
  {
    path: '/api/v1/notifications/health',
    method: 'get',
    public: true,
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
      pathRewrite: { '^/api/v1/notifications/health': '/health' },
    },
  },
  /**
   * =========================
   * SETTING ROUTES
   * =========================
   */
  {
    path: '/api/v1/settings/categories',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/categories',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/definitions',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/definitions',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/definitions/:uuid/audit-logs',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/categories/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/categories/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/categories/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/definitions/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/definitions/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/definitions/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/effective',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/all-effective',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/business',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/branch',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/settings/user',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  /**
   * =========================
   * TOKEN ROUTES (API Keys, PATs, Integration Tokens)
   * NOT for JWT auth tokens — those go through /auth
   * =========================
   */
  // IMPORTANT: /tokens/validate must come before /tokens/:uuid
  {
    path: '/api/v1/tokens/validate',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/tokens',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/tokens',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/tokens/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/tokens/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/tokens/:uuid/revoke',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/tokens/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  /**
   * =========================
   * USER MANAGEMENT (EXTENDED)
   * =========================
   */
  {
    path: '/api/v1/users/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/users/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/users/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  /**
   * =========================
   * RBAC ROUTES
   * =========================
   */
  // Roles
  {
    path: '/api/v1/roles',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/roles',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/roles/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/roles/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/roles/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/roles/:uuid/reactivate',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/roles/:uuid/permissions',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/roles/:uuid/permissions',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: {
        '^/api/v1': '/cs/api/v1',
      },
    },
  },
  {
    path: '/api/v1/roles/:uuid/permissions',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: {
        '^/api/v1': '/cs/api/v1',
      },
    },
  },
  {
    path: '/api/v1/roles/:uuid/permission-groups',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/roles/:uuid/permission-groups',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/roles/:uuid/permission-groups/:groupUuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  // Permissions
  {
    path: '/api/v1/permissions',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permissions',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permissions/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permissions/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permissions/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permissions/:uuid/reactivate',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  // Permission Groups
  {
    path: '/api/v1/permission-groups',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permission-groups',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permission-groups/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permission-groups/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permission-groups/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permission-groups/:uuid/permissions',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/permission-groups/:uuid/permissions/:permissionUuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  // User Roles
  {
    path: '/api/v1/user-roles',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/user-roles',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  // /me must come before /:userUuid
  {
    path: '/api/v1/user-roles/me',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/user-roles/:userUuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/user-roles',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/user-roles/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/user-roles/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  /**
   * =========================
   * BUSINESS & BRANCH ROUTES
   * =========================
   */
  {
    path: '/api/v1/businesses',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/businesses',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/businesses/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/businesses/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/businesses/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/branches',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/branches',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/branches/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/branches/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/branches/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  /**
   * =========================
   * SUBSCRIPTION & PAYMENT ROUTES
   * =========================
   */
  // Plans
  {
    path: '/api/v1/subscription-plans',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscription-plans',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  // Prices on the public website; before /:uuid
  {
    path: '/api/v1/subscription-plans/public',
    method: 'get',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscription-plans/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscription-plans/:uuid',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscription-plans/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  // Subscriptions
  {
    path: '/api/v1/subscriptions',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscriptions',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscriptions/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscriptions/:uuid/upgrade',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscriptions/:uuid/renew',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscriptions/:uuid/cancel',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/subscriptions/:uuid/resume',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  // Stripe (subscriptions)
  {
    path: '/api/v1/stripe/checkout',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/stripe/webhook',
    method: 'post',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  // Bank transfer (subscriptions)
  {
    path: '/api/v1/bank-transfer/submit',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/bank-transfer/admin/submissions',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/bank-transfer/admin/submissions/:uuid/receipt',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/bank-transfer/admin/submissions/:uuid/approve',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/bank-transfer/admin/submissions/:uuid/reject',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  // Payments
  {
    path: '/api/v1/payments',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/payments',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/payments/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/payments/:uuid/refund',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  // Cards
  {
    path: '/api/v1/cards',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/cards',
    method: 'post',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/cards/:uuid',
    method: 'get',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/cards/:uuid',
    method: 'delete',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },
  {
    path: '/api/v1/cards/:uuid/default',
    method: 'patch',
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  },

  // ── Demo and application requests of the public website ─────────────────────
  ...[
    ['post', '/api/v1/contact-requests', true],
    ['get', '/api/v1/contact-requests'],
    ['patch', '/api/v1/contact-requests/:id'],
  ].map(([method, path, isPublic = false]) => ({
    path,
    method,
    public: isPublic,
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/api/v1': '/cs/api/v1' },
    },
  })),

  // ── Customer Display (POS dual-screen) ─────────────────────────────────────
  {
    // Express route patterns don't support "**"; use a prefix mount instead.
    path: '/api/v1/customer-display',
    method: 'use',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      // NOTE:
      // Because this route is mounted with `app.use('/api/v1/customer-display', ...)`,
      // Express strips the mount path and the proxy sees req.url like `/branch/...`.
      // So we must rewrite from the start of the *stripped* path.
      pathRewrite: { '^/': '/cs/api/v1/customer-display/' },
    },
  },
  {
    // Uploaded customer-display images (branding + promotions). core-system stores
    // their URLs as `/cs/static/customer-display/...`, so expose that path as-is.
    path: '/cs/static/customer-display',
    method: 'use',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      pathRewrite: { '^/': '/cs/static/customer-display/' },
    },
  },

  /**
   * =========================
   * WEBSOCKET ROUTES (PROXIED)
   * =========================
   */
  {
    path: '/socket.io',
    method: 'use',
    public: true,
    ws: true,
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
      pathRewrite: { '^/': '/socket.io/' },
    },
  },
];
