const amqplib = require('amqplib');
const logger = require('@peek/shared-logger');

let connection;
let channels = [];

async function connect() {
  if (connection) return connection;

  connection = await amqplib.connect(process.env.RABBITMQ_URL || 'amqp://localhost:5672', {
    heartbeat: 30,
  });

  connection.on('error', (err) => logger.error('RabbitMQ connection error', err));
  connection.on('close', () => {
    logger.warn('RabbitMQ connection closed, reconnecting...');
    connection = null;
    setTimeout(connect, 5000);
  });

  return connection;
}

async function createChannel() {
  const conn = await connect();
  const channel = await conn.createChannel();
  channels.push(channel);
  return channel;
}

async function close() {
  await Promise.all(channels.map((ch) => ch.close()));
  if (connection) await connection.close();
  connection = null;
}

module.exports = { connect, createChannel, close };
