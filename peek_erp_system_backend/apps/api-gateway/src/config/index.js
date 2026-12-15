const routes = require('./routes');
const security = require('./security');

const gatewayConfig = {
  version: '1.0.0',
  prefix: '/api',
  environment: process.env.NODE_ENV || 'development',

  // Messaging config (important)
  messaging: {
    rpcTimeout: 5000,
    retryAttempts: 2,
  },

  // Global limits
  limits: {
    requestSize: '1mb',
  },
};

module.exports = {
  routes,
  security,
  gatewayConfig,
};
