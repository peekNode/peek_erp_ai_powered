const http = require('http');
const path = require('path');
require('dotenv').config({ override: true, path: path.resolve(__dirname, '../.env') });

// Assuming this exists from previous structure
try {
  require('./globals/logger');
} catch (e) {}

const app = require('./app');

// Switch to new socket logic
const { initSocket } = require('./sockets/notification.socket');

const { sequelize, testConnection } = require('./config/database');
const { applyUniqueRules } = require('./config/uniqueRules');
require('./models'); // Import models to register them with Sequelize before syncing

// RabbitMQ imports
const { connectRabbitMQ } = require('./messaging/rabbitmq');
const { consumePush } = require('./messaging/consumers/push.consumer');
const { consumeSms } = require('./messaging/consumers/sms.consumer');
const { consumeEmail } = require('./messaging/consumers/email.consumer');

const PORT = process.env.PORT || 3003;

async function startServer() {
  await testConnection();

  // Note: since we changed models completely, alter: true might drop columns or fail.
  // Note: since we changed models completely, force: true will drop all tables and recreate them cleanly
  await applyUniqueRules(sequelize);
  await sequelize.sync({ alter: true });

  const server = http.createServer(app);

  // Initialize WebSockets
  initSocket(server);

  // Initialize RabbitMQ and Consumers
  await connectRabbitMQ();
  consumePush();
  consumeSms();
  consumeEmail();

  server.listen(PORT, () => {
    console.log('Enterprise Notification Service running on port ' + PORT);
    console.log(`Swagger Docs available at http://localhost:${PORT}/docs`);
  });
}

startServer();
