const messaging = require('@peek/shared-messaging');
const logger = require('../../globals/logger');

function registerSystemEventsConsumer() {
  try {
    messaging.subscribe('system.events', 'api-gateway.system.events', async (message) => {
      try {
        logger.info('📥 System event received', {
          event: message?.type,
          correlationId: message?.correlationId,
        });

        // Example use cases:
        // - cache invalidation
        // - feature toggles
        // - system sync
      } catch (err) {
        logger.error('❌ System event handler failed', {
          error: err.message,
        });
      }
    });

    logger.info('✅ system.events consumer registered', {
      queue: 'api-gateway.system.events',
    });
  } catch (err) {
    logger.error('❌ Failed to register system.events consumer', {
      error: err.message,
    });
  }
}

// auto-execute on import
registerSystemEventsConsumer();
