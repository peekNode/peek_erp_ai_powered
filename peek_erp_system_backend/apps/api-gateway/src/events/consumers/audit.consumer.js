const messaging = require('@peek/shared-messaging');
const logger = require('../../globals/logger');

function registerAuditConsumer() {
  try {
    messaging.subscribe('audit.logs', 'api-gateway.audit.logs', async (message) => {
      try {
        logger.info('📊 Audit event', {
          action: message?.data?.action,
          user: message?.data?.userId,
          correlationId: message?.correlationId,
        });

        // You can later:
        // - push to ELK / Datadog
        // - store in DB
        // - monitor suspicious activity
      } catch (err) {
        logger.error('❌ Audit handler failed', {
          error: err.message,
        });
      }
    });

    logger.info('✅ audit.logs consumer registered', {
      queue: 'api-gateway.audit.logs',
    });
  } catch (err) {
    logger.error('❌ Failed to register audit.logs consumer', {
      error: err.message,
    });
  }
}

// auto-execute
registerAuditConsumer();
