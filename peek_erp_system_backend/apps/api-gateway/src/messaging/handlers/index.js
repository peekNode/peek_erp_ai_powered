const logger = require('../../globals/logger');

function loadHandlers() {
  try {
    // Example:
    // require('./notification.handler');

    logger.info('📥 Messaging handlers loaded');
  } catch (err) {
    logger.warn('No handlers loaded or failed', {
      error: err.message,
    });
  }
}

module.exports = { loadHandlers };
