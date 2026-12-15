const path = require('path');
require('dotenv').config({ override: true, path: path.resolve(__dirname, '../.env') });

require('./globals/logger');
const app = require('./app');

// CRITICAL FIX: Import sequelize from './models' so all tables and relationships are registered BEFORE syncing.
const { sequelize } = require('./models');
const { testConnection } = require('./config/database');
const {
  startSubscriptionExpiryJob,
} = require('./modules/subscription/jobs/subscriptionExpiry.job');

const PORT = process.env.PORT || 3001;

async function startServer() {
  try {
    // 1. Test connection to PostgreSQL
    if (testConnection) {
      await testConnection();
    } else {
      await sequelize.authenticate();
      console.log('✅ Database connected.');
    }

    // 3. Start the server
    app.listen(PORT, () => {
      console.log(`🚀 core-system running on port ${PORT}`);
    });

    // 4. Background jobs (non-blocking)
    startSubscriptionExpiryJob();
  } catch (error) {
    console.error('❌ Failed to start the server:', error);
    process.exit(1); // Exit process if DB connection fails
  }
}

startServer();
