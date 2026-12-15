require('dotenv').config();
const { Sequelize } = require('sequelize');

const dbName = process.env.DB_NAME || process.env.CORE_BUSINESS_DB_NAME;
const dbUser = process.env.DB_USER || process.env.CORE_BUSINESS_DB_USER;
const dbPassword = process.env.DB_PASSWORD || process.env.CORE_BUSINESS_DB_PASSWORD;
const dbHost = process.env.DB_HOST || process.env.CORE_BUSINESS_DB_HOST;
const dbPort = process.env.DB_PORT || process.env.CORE_BUSINESS_DB_PORT;

const sequelize = new Sequelize(dbName, dbUser, dbPassword, {
  host: dbHost,
  port: dbPort,
  dialect: 'postgres',
  logging: false, // Disable in production
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

async function testConnection() {
  try {
    await sequelize.authenticate();
    console.log('Database connection has been established successfully for core-business service.');
  } catch (error) {
    console.error('Unable to connect to the database:', error);
    process.exit(1);
  }
}

module.exports = { sequelize, testConnection };
