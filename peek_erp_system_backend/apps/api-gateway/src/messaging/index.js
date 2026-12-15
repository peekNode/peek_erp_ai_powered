const { registerConsumers } = require('./consumers');
const publisher = require('./publisher');
const logger = require('../globals/logger');

async function initMessaging() {
  try {
    await registerConsumers();
    return true;
  } catch (err) {
    logger.error('❌ Messaging init failed', { error: err.message });
    return false;
  }
}

module.exports = { initMessaging, publishEvent: publisher.publishEvent };
