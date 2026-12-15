const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://localhost:5672';
const EVENTS_EXCHANGE = process.env.RABBITMQ_EXCHANGE_EVENTS || 'peek.events';
const RPC_EXCHANGE = process.env.RABBITMQ_EXCHANGE_RPC || 'peek.rpc';
const DLX_EXCHANGE = process.env.RABBITMQ_EXCHANGE_DLX || 'peek.dlx';

module.exports = { RABBITMQ_URL, EVENTS_EXCHANGE, RPC_EXCHANGE, DLX_EXCHANGE };
