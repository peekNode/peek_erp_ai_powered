const amqp = require('amqplib');
const logger = require('../globals/logger');

let connection;
let channel;

const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';

async function connect() {
  if (connection && channel) return { connection, channel };

  try {
    connection = await amqp.connect(RABBITMQ_URL);
    channel = await connection.createChannel();
    logger.info('✅ RabbitMQ connected');

    connection.on('error', (err) => {
      logger.error('❌ RabbitMQ connection error', err);
    });

    connection.on('close', () => {
      logger.warn('⚠️ RabbitMQ connection closed. Reconnecting...');
      setTimeout(connect, 3000); // retry after 3s
    });

    return { connection, channel };
  } catch (err) {
    logger.error('❌ RabbitMQ init failed', err);
    setTimeout(connect, 3000);
  }
}

function getChannel() {
  if (!channel) throw new Error('RabbitMQ channel not ready');
  return channel;
}

module.exports = { connect, getChannel };
