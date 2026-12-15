const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:7003';

module.exports = [
  {
    path: /^\/api\/v1\/notifications(?:\/.*)?$/,
    method: 'all',
    public: false,
    proxy: {
      target: NOTIFICATION_SERVICE_URL,
      options: { pathRewrite: { '^/api/v1/notifications': '/api/notifications' } },
    },
  },
];
