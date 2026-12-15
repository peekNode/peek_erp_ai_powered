const messaging = require('@peek/shared-messaging');
const { loadConsumers } = require('../events/consumers');
const logger = require('../globals/logger');

async function registerConsumers() {
  try {
    await messaging.connect();
    loadConsumers();
    logger.info('📥 Gateway consumers initialized');
    return true;
  } catch (err) {
    logger.error('❌ RabbitMQ not available - consumers skipped', err);
    return false;
  }
}

module.exports = { registerConsumers };
