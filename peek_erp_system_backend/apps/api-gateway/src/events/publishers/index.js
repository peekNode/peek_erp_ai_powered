const { publishEvent } = require('../../messaging/publisher');
const logger = require('../../globals/logger');

async function publish(eventName, payload, req = null) {
  try {
    const correlationId = req?.correlationId || null;

    const success = await publishEvent(eventName, payload, {
      correlationId,
    });

    if (!success) {
      logger.warn('⚠️ Event publish returned false', {
        event: eventName,
        correlationId,
      });
    }

    return success;
  } catch (err) {
    logger.error('❌ Event publish wrapper failed', {
      event: eventName,
      error: err.message,
    });

    return false; // never throw
  }
}

module.exports = {
  publish,
};
