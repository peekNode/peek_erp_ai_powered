require('module-alias/register');
const path = require('path');
require('dotenv').config({ override: true, path: path.resolve(__dirname, '../.env') });

const security = require('./config/security');
console.log('=== GATEWAY STARTUP ===');
console.log('Loaded JWT_SECRET:', security.jwt.secret);

const logger = require('./globals/logger');
const app = require('./app');
const { initMessaging } = require('./messaging');

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    // 🔌 Initialize RabbitMQ (non-blocking safe)
    const messagingReady = await initMessaging();

    if (!messagingReady) {
      logger.warn('⚠️ Messaging not available - running in degraded mode');
    }

    // 🚀 Start HTTP server
    const server = app.listen(PORT, () => {
      logger.info(`🚀 API Gateway running on port ${PORT}`, {
        port: PORT,
        messaging: messagingReady ? 'connected' : 'degraded',
        environment: process.env.NODE_ENV,
      });
    });

    // 🔌 Handle WebSocket Upgrades globally via proxy middleware
    if (app.wsProxies && app.wsProxies.length > 0) {
      server.on('upgrade', (req, socket, head) => {
        // Forward the upgrade request to all registered WS proxies
        // http-proxy-middleware natively filters the target paths if defined in context
        app.wsProxies.forEach((wsProxy) => {
          wsProxy.upgrade(req, socket, head);
        });
      });
      logger.info(
        `🔌 WebSocket Proxies successfully bound to upgrade event (${app.wsProxies.length} active)`,
      );
    }
  } catch (err) {
    logger.error('❌ Failed to start server', {
      error: err.message,
      stack: err.stack,
    });

    // ❗ Do NOT crash immediately (optional)
    process.exit(1);
  }
}

startServer();
