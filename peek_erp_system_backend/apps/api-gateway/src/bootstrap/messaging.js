const messaging = require('@peek/shared-messaging');
const logger = require('../globals/logger');
const { loadConsumers } = require('../events/consumers');

async function initMessaging() {
  try {
    await messaging.connect();

    logger.info('✅ RabbitMQ connected');

    // 🔥 LOAD CONSUMERS HERE
    loadConsumers();

    return true;
  } catch (err) {
    logger.error('❌ Messaging init failed', {
      error: err.message,
    });

    return false; // never crash app
  }
}

module.exports = { initMessaging };
