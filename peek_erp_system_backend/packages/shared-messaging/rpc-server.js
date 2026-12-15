const { createChannel } = require('./connection');
const { RPC_EXCHANGE } = require('./exchange');
const logger = require('@peek/shared-logger');

async function rpcServe(routingKey, handler) {
  const channel = await createChannel();
  await channel.assertExchange(RPC_EXCHANGE, 'direct', { durable: true });
  const q = await channel.assertQueue(routingKey, { durable: true });
  await channel.bindQueue(q.queue, RPC_EXCHANGE, routingKey);

  channel.prefetch(1);

  channel.consume(q.queue, async (msg) => {
    if (!msg) return;
    try {
      const payload = JSON.parse(msg.content.toString());
      const result = await handler(payload);

      channel.sendToQueue(msg.properties.replyTo, Buffer.from(JSON.stringify(result)), {
        correlationId: msg.properties.correlationId,
      });
      channel.ack(msg);
    } catch (err) {
      logger.error('RPC handler error', { error: err.message });
      channel.nack(msg, false, false);
    }
  });

  logger.info('RPC server listening', { routingKey });
}

module.exports = { rpcServe };
