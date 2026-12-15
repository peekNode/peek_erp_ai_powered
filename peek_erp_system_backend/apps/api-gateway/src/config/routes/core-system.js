const CORE_SYSTEM_URL = process.env.CORE_SYSTEM_URL || 'http://localhost:7001';

module.exports = [
  // ══════════════════════════════════════════════════════════════════════════
  // AUTH — Public (no authentication required)
  // ══════════════════════════════════════════════════════════════════════════
  {
    path: '/api/v1/auth/login',
    method: 'post',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/login': '/cs/api/v1/auth/login' } },
    },
  },
  {
    path: '/api/v1/auth/refresh',
    method: 'post',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/refresh': '/cs/api/v1/auth/refresh' } },
    },
  },
  // Legacy alias kept for backward-compat
  {
    path: '/api/v1/auth/refresh-token',
    method: 'post',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/refresh-token': '/cs/api/v1/auth/refresh' } },
    },
  },
  {
    path: '/api/v1/auth/forgot-password',
    method: 'post',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: {
        pathRewrite: { '^/api/v1/auth/forgot-password': '/cs/api/v1/auth/forgot-password' },
      },
    },
  },
  {
    path: '/api/v1/auth/reset-password',
    method: 'post',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: {
        pathRewrite: { '^/api/v1/auth/reset-password': '/cs/api/v1/auth/reset-password' },
      },
    },
  },
  {
    path: '/api/v1/auth/2fa/login',
    method: 'post',
    public: true,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/2fa/login': '/cs/api/v1/auth/2fa/login' } },
    },
  },

  // ══════════════════════════════════════════════════════════════════════════
  // AUTH — Protected (requires valid JWT access token)
  // ══════════════════════════════════════════════════════════════════════════
  {
    path: '/api/v1/auth/logout',
    method: 'post',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/logout': '/cs/api/v1/auth/logout' } },
    },
  },
  {
    path: '/api/v1/auth/logout-all',
    method: 'post',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/logout-all': '/cs/api/v1/auth/logout-all' } },
    },
  },
  {
    path: '/api/v1/auth/change-password',
    method: 'post',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: {
        pathRewrite: { '^/api/v1/auth/change-password': '/cs/api/v1/auth/change-password' },
      },
    },
  },
  {
    path: '/api/v1/auth/set-pin',
    method: 'post',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/set-pin': '/cs/api/v1/auth/set-pin' } },
    },
  },
  {
    path: '/api/v1/auth/change-pin',
    method: 'post',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/change-pin': '/cs/api/v1/auth/change-pin' } },
    },
  },
  {
    path: '/api/v1/auth/verify-pin',
    method: 'post',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/verify-pin': '/cs/api/v1/auth/verify-pin' } },
    },
  },
  {
    path: '/api/v1/auth/2fa/enable',
    method: 'post',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/2fa/enable': '/cs/api/v1/auth/2fa/enable' } },
    },
  },
  {
    path: '/api/v1/auth/2fa/verify',
    method: 'post',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/2fa/verify': '/cs/api/v1/auth/2fa/verify' } },
    },
  },
  {
    path: '/api/v1/auth/2fa/disable',
    method: 'post',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/auth/2fa/disable': '/cs/api/v1/auth/2fa/disable' } },
    },
  },

  // ══════════════════════════════════════════════════════════════════════════
  // USERS — Protected
  // ══════════════════════════════════════════════════════════════════════════

  // /users/me must come before the :uuid wildcard
  {
    path: '/api/v1/users/me',
    method: 'get',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/users/me': '/cs/api/v1/users/me' } },
    },
  },
  {
    path: '/api/v1/users/me',
    method: 'patch',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/users/me': '/cs/api/v1/users/me' } },
    },
  },
  {
    path: /^\/api\/v1\/users(?:\/.*)?$/,
    method: 'all',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: {
        pathRewrite: { '^/api/v1/users': '/cs/api/v1/users' },
      },
    },
  },

  // ══════════════════════════════════════════════════════════════════════════
  // RBAC — Protected
  // ══════════════════════════════════════════════════════════════════════════
  {
    path: /^\/api\/v1\/roles(?:\/.*)?$/,
    method: 'all',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/roles': '/cs/api/v1/roles' } },
    },
  },
  {
    path: /^\/api\/v1\/permissions(?:\/.*)?$/,
    method: 'all',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/permissions': '/cs/api/v1/permissions' } },
    },
  },
  {
    path: /^\/api\/v1\/permission-groups(?:\/.*)?$/,
    method: 'all',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/permission-groups': '/cs/api/v1/permission-groups' } },
    },
  },
  {
    path: /^\/api\/v1\/user-roles(?:\/.*)?$/,
    method: 'all',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/user-roles': '/cs/api/v1/user-roles' } },
    },
  },
  {
    path: '/api/v1/me/permissions',
    method: 'get',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/me/permissions': '/cs/api/v1/me/permissions' } },
    },
  },

  // ══════════════════════════════════════════════════════════════════════════
  // BUSINESS & BRANCH — Protected
  // ══════════════════════════════════════════════════════════════════════════
  {
    path: /^\/api\/v1\/businesses(?:\/.*)?$/,
    method: 'all',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/businesses': '/cs/api/v1/businesses' } },
    },
  },
  {
    path: /^\/api\/v1\/branches(?:\/.*)?$/,
    method: 'all',
    public: false,
    proxy: {
      target: CORE_SYSTEM_URL,
      options: { pathRewrite: { '^/api/v1/branches': '/cs/api/v1/branches' } },
    },
  },
];
