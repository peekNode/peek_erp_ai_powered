// src/config/cliConfig.js
require('dotenv').config();

const dbUser = process.env.DB_USER || process.env.CORE_SYSTEM_DB_USER;
const dbPassword = process.env.DB_PASSWORD || process.env.CORE_SYSTEM_DB_PASSWORD;
const dbName = process.env.DB_NAME || process.env.CORE_SYSTEM_DB_NAME;
const dbHost = process.env.DB_HOST || process.env.CORE_SYSTEM_DB_HOST;
const dbPort = process.env.DB_PORT || process.env.CORE_SYSTEM_DB_PORT;
const dbNameTest = process.env.DB_NAME_TEST || process.env.CORE_SYSTEM_DB_NAME_TEST;

module.exports = {
  development: {
    username: dbUser,
    password: dbPassword,
    database: dbName,
    host: dbHost,
    port: dbPort,
    dialect: 'postgres',
    logging: false,
  },
  test: {
    username: dbUser,
    password: dbPassword,
    database: dbNameTest,
    host: dbHost,
    port: dbPort,
    dialect: 'postgres',
    logging: false,
  },
  production: {
    username: dbUser,
    password: dbPassword,
    database: dbName,
    host: dbHost,
    port: dbPort,
    dialect: 'postgres',
    logging: false,
  },
};
