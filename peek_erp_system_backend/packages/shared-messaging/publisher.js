const { createChannel } = require('./connection');
const { EVENTS_EXCHANGE } = require('./exchange');
const { validateMessage } = require('./message-schema');
const { generateCorrelationId } = require('./utils/correlation');
const logger = require('@peek/shared-logger');

async function publish(eventType, data, options = {}) {
  const channel = await createChannel();
  const message = {
    id: options.id || generateCorrelationId(),
    type: eventType,
    version: '1.0',
    source: options.source || 'unknown',
    timestamp: new Date().toISOString(),
    correlationId: options.correlationId || generateCorrelationId(),
    data,
  };

  const { valid, errors } = validateMessage(message);
  if (!valid) {
    logger.error('Invalid event message', { errors, message });
    throw new Error('Invalid event message schema');
  }

  await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
  channel.publish(EVENTS_EXCHANGE, eventType, Buffer.from(JSON.stringify(message)), {
    persistent: true,
  });

  logger.info('Published message', { eventType, correlationId: message.correlationId });
  return message.correlationId;
}

module.exports = { publish };
