const logger = require('../../globals/logger');

function loadConsumers() {
  try {
    // Register all consumers here
    require('./system-events.consumer');
    require('./audit.consumer');

    logger.info('📥 Event consumers loaded');
  } catch (err) {
    logger.error('❌ Failed to load consumers', {
      error: err.message,
    });
  }
}

module.exports = { loadConsumers };
