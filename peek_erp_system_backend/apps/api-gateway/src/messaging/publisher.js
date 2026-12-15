const messaging = require('@peek/shared-messaging');
const logger = require('../globals/logger');

async function publishEvent(eventType, payload, options = {}) {
  try {
    logger.info('➡️ Outgoing event publish', {
      eventType,
      correlationId: options.correlationId || null,
      requestId: options.requestId || null,
      serviceName: 'api-gateway',
    });

    await messaging.publish(eventType, payload, {
      source: 'api-gateway',
      correlationId: options.correlationId,
    });

    logger.info(`📤 Event published: ${eventType}`);
    return true;
  } catch (err) {
    logger.error(`❌ Failed to publish event: ${eventType}`, err);
    return false;
  }
}

module.exports = { publishEvent };
