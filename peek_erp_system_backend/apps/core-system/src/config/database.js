// src/config/database.js
require('dotenv').config();
const { Sequelize } = require('sequelize');

// ────────────── Sequelize instance for runtime ──────────────
const dbName = process.env.DB_NAME || process.env.CORE_SYSTEM_DB_NAME;
const dbUser = process.env.DB_USER || process.env.CORE_SYSTEM_DB_USER;
const dbPassword = process.env.DB_PASSWORD || process.env.CORE_SYSTEM_DB_PASSWORD;
const dbHost = process.env.DB_HOST || process.env.CORE_SYSTEM_DB_HOST;
const dbPort = process.env.DB_PORT || process.env.CORE_SYSTEM_DB_PORT;

const sequelize = new Sequelize(dbName, dbUser, dbPassword, {
  host: dbHost,
  port: dbPort,
  dialect: 'postgres', // must be specified
  logging: false, // set to console.log for debugging
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

// Optional helper to test connection
async function testConnection() {
  try {
    await sequelize.authenticate();
    console.log(
      '✅ Database connection has been established successfully for core-system Service.',
    );
  } catch (error) {
    console.error('❌ Unable to connect to the database:', error);
    process.exit(1);
  }
}

module.exports = {
  sequelize, // for runtime use in your models
  testConnection,
};
