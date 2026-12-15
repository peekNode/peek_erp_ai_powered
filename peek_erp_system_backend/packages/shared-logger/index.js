// packages/shared-logger/index.js
const winston = require('winston');
require('winston-daily-rotate-file');

const { combine, timestamp, printf, colorize } = winston.format;

// Custom log format
const logFormat = printf(({ level, message, timestamp, stack }) => {
  return `${timestamp} [${level}]: ${stack || message}`;
});

// Console transport for dev
const consoleTransport = new winston.transports.Console({
  format: combine(colorize(), timestamp(), logFormat),
});

// File transport for production with daily rotation
const fileTransport = new winston.transports.DailyRotateFile({
  filename: 'logs/%DATE%-application.log',
  datePattern: 'YYYY-MM-DD',
  zippedArchive: true,
  maxSize: '20m',
  maxFiles: '14d',
  level: 'info',
  format: combine(timestamp(), logFormat),
});

// Logger instance
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(timestamp(), logFormat),
  transports: [consoleTransport, fileTransport],
  exceptionHandlers: [consoleTransport, fileTransport],
  rejectionHandlers: [consoleTransport, fileTransport],
  exitOnError: false,
});

// Optional: add debug method
logger.debugLog = (...args) => {
  if (process.env.NODE_ENV !== 'production') {
    logger.debug(...args);
  }
};

module.exports = logger;
