const amqp = require('amqplib');
const logger = require('../globals/logger');

const AMQP_URL = process.env.RABBITMQ_URL || 'amqp://localhost';
let connection = null;
let channel = null;

const QUEUES = {
  PUSH: 'notification.push.queue',
  SMS: 'notification.sms.queue',
  EMAIL: 'notification.email.queue',
};

// Dead-letter configurations for re-queuing
const DLX_EXCHANGE = 'notification.dlx.exchange';
const RETRY_EXCHANGE = 'notification.retry.exchange';

async function connectRabbitMQ() {
  try {
    connection = await amqp.connect(AMQP_URL);
    channel = await connection.createChannel();

    // Never log the password that is part of the address
    logger.info(`✅ Connected to RabbitMQ at ${AMQP_URL.replace(/\/\/[^@/]*@/, '//***@')}`);

    // Setup direct exchanges
    await channel.assertExchange(DLX_EXCHANGE, 'direct', { durable: true });
    await channel.assertExchange(RETRY_EXCHANGE, 'direct', { durable: true });

    // Setup queues with DLX routing
    for (const queue of Object.values(QUEUES)) {
      await channel.assertQueue(queue, {
        durable: true,
        deadLetterExchange: DLX_EXCHANGE,
        deadLetterRoutingKey: queue, // Route failed messages to DLX
      });

      // Bind main queue to retry exchange (so delayed msgs can route back here)
      await channel.bindQueue(queue, RETRY_EXCHANGE, queue);

      // Setup a delay queue per main queue (messages sit here until TTL expires)
      const delayQueue = `${queue}.delay`;
      await channel.assertQueue(delayQueue, {
        durable: true,
        deadLetterExchange: RETRY_EXCHANGE,
        deadLetterRoutingKey: queue,
        messageTtl: 30000, // Hardcoded 30 seconds backoff for demo
      });

      await channel.bindQueue(delayQueue, DLX_EXCHANGE, queue);
    }

    return { connection, channel };
  } catch (error) {
    logger.error('❌ Failed to connect to RabbitMQ');
    logger.error(error.message);
    throw error;
  }
}

function getChannel() {
  if (!channel) throw new Error('RabbitMQ channel not initialized');
  return channel;
}

module.exports = {
  connectRabbitMQ,
  getChannel,
  QUEUES,
  DLX_EXCHANGE,
};
