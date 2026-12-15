const { createChannel } = require('./connection');
const { RPC_EXCHANGE } = require('./exchange');
const { generateCorrelationId } = require('./utils/correlation');
// eslint-disable-next-line no-unused-vars
const logger = require('@peek/shared-logger');

async function rpcRequest(routingKey, payload, timeout = 5000) {
  const channel = await createChannel();
  const correlationId = generateCorrelationId();
  const q = await channel.assertQueue('', { exclusive: true });

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('RPC Timeout')), timeout);

    channel.consume(
      q.queue,
      (msg) => {
        if (msg.properties.correlationId === correlationId) {
          clearTimeout(timer);
          resolve(JSON.parse(msg.content.toString()));
        }
      },
      { noAck: true },
    );

    // Ensure exchange is declared before publishing (amqplib assert* returns a promise).
    (async () => {
      try {
        await channel.assertExchange(RPC_EXCHANGE, 'direct', { durable: true });
        channel.publish(RPC_EXCHANGE, routingKey, Buffer.from(JSON.stringify(payload)), {
          correlationId,
          replyTo: q.queue,
        });
      } catch (err) {
        clearTimeout(timer);
        reject(err);
      }
    })();
  });
}

module.exports = { rpcRequest };
