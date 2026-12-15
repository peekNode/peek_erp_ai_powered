const messaging = require('@peek/shared-messaging');
const logger = require('../globals/logger');

/**
 * Sends an RPC request to a service via RabbitMQ.
 *
 * @param {string} pattern - The routing key or service pattern.
 * @param {object} payload - Data to send.
 * @param {object} options - Optional settings: timeout, retries, correlationId.
 */
async function rpcRequest(pattern, payload = {}, options = {}) {
  const { timeout = 5000, retries = 2, correlationId = null, requestId = null } = options;

  let attempt = 0;

  while (attempt <= retries) {
    try {
      const message = {
        ...payload,
        meta: {
          correlationId,
          requestId,
          source: 'api-gateway',
          attempt,
          timestamp: new Date().toISOString(),
        },
      };

      logger.info('➡️ Outgoing RPC call', {
        pattern,
        correlationId,
        requestId,
        serviceName: 'api-gateway',
      });

      const response = await messaging.rpcRequest(pattern, message, timeout);

      logger.info('✅ RPC success', { pattern, attempt, correlationId });

      return response;
    } catch (err) {
      attempt++;

      logger.warn('⚠️ RPC attempt failed', {
        pattern,
        attempt,
        error: err.message,
        correlationId,
      });

      if (attempt > retries) {
        logger.error('❌ RPC failed after retries', {
          pattern,
          retries,
          correlationId,
        });
        throw err;
      }
    }
  }
}

module.exports = { rpcRequest };
