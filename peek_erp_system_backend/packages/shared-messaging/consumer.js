const { createChannel } = require('./connection');
const { EVENTS_EXCHANGE, DLX_EXCHANGE } = require('./exchange');
const logger = require('@peek/shared-logger');
const { validateMessage } = require('./message-schema');

async function subscribe(routingKey, queueName, handler) {
  const channel = await createChannel();

  await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
  await channel.assertExchange(DLX_EXCHANGE, 'fanout', { durable: true });

  await channel.assertQueue(queueName, { durable: true, deadLetterExchange: DLX_EXCHANGE });
  await channel.bindQueue(queueName, EVENTS_EXCHANGE, routingKey);

  channel.prefetch(10);

  channel.consume(queueName, async (msg) => {
    if (!msg) return;
    try {
      const content = JSON.parse(msg.content.toString());
      // eslint-disable-next-line no-unused-vars
      const { valid, errors } = validateMessage(content);
      if (!valid) throw new Error('Invalid message schema');

      await handler(content);

      channel.ack(msg);
    } catch (err) {
      logger.error('Message handling failed', { error: err.message });
      channel.nack(msg, false, false);
    }
  });

  logger.info('Subscribed to queue', { queueName, routingKey });
}

module.exports = { subscribe };
