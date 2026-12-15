// src/middlewares/error.middleware.js

const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const logger = require('../globals/logger');

/** Passwords, tokens and codes must never reach the logs. */
const SECRET_KEY = /password|secret|token|pin$|otp|^code$/i;
const hideSecrets = (key, value) => (SECRET_KEY.test(key) && value ? '[hidden]' : value);

/**
 * Global Express error-handling middleware
 *
 * @param {Error} err - The error object
 * @param {import('express').Request} req - Express request
 * @param {import('express').Response} res - Express response
 * @param {import('express').NextFunction} next - Next function (unused here)
 */
// eslint-disable-next-line no-unused-vars
function errorMiddleware(err, req, res, next) {
  const isProduction = process.env.NODE_ENV === 'production';

  // ─── Trace / Correlation ID ────────────────────────────────────────
  const traceId =
    req.context?.trace_id ||
    req.headers?.['x-request-id'] ||
    req.headers?.['x-correlation-id'] ||
    null;

  // ─── Default fallback values ───────────────────────────────────────
  let statusCode = 500;
  let clientMessage = 'Internal Server Error';
  let errorCode = 'SERVER_ERROR';
  let logLevel = 'error';

  // ─── Determine error category & client-safe message ────────────────
  if (err instanceof ApiError) {
    statusCode = err.statusCode || 500;
    clientMessage = err.message || 'Operation failed';
    errorCode = err.errorCode || 'API_ERROR';
    logLevel = statusCode >= 500 ? 'error' : 'warn';
  } else if (err.name === 'SequelizeValidationError') {
    statusCode = 400;
    clientMessage = 'Validation failed';
    errorCode = 'VALIDATION_ERROR';
    logLevel = 'warn';
  } else if (err.name === 'SequelizeUniqueConstraintError') {
    statusCode = 409;
    clientMessage = 'Duplicate resource';
    errorCode = 'DUPLICATE_RESOURCE';
    logLevel = 'warn';
  } else if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
    statusCode = 401;
    clientMessage = 'Invalid or expired token';
    errorCode = 'AUTH_TOKEN_INVALID';
    logLevel = 'warn';
  } else {
    // Unknown / unexpected error
    statusCode = err.status || err.statusCode || 500;
    clientMessage = isProduction ? 'Internal Server Error' : err.message || 'Unexpected error';
    errorCode = err.code || 'SERVER_ERROR';
  }

  // ─── Prepare rich log context ──────────────────────────────────────
  const logContext = {
    traceId,
    level: logLevel,
    statusCode,
    errorCode,

    method: req.method,
    path: req.originalUrl || req.url,

    message: err.message || '[no message]',
    errorName: err.name || 'Error',

    stack: isProduction ? undefined : (err.stack || '').split('\n').slice(0, 12).join('\n'),

    request: {
      method: req.method,
      path: req.originalUrl || req.url,
      ip: req.ip || req.connection?.remoteAddress || 'unknown',
      userAgent: req.headers?.['user-agent'],
      userUuid: req.context?.user_uuid || null,
      body:
        req.body && Object.keys(req.body).length > 0
          ? JSON.stringify(req.body, hideSecrets).slice(0, 2000)
          : undefined,
    },

    tags: ['auth', 'express-error'],
  };
  // ─── Log ────────────────────────────────────────────────────────────
  const logFn = typeof logger[logLevel] === 'function' ? logger[logLevel] : logger.error;
  console.log('LOGGER DEBUG:', logger);
  logFn('[ERROR]', logContext);

  // ─── Optional: send to external error tracking (Sentry, etc.) ───────
  // if (process.env.SENTRY_DSN && statusCode >= 500) {
  //   Sentry.captureException(err, {
  //     extra: { traceId, request: logContext.request, errorCode },
  //     tags: { errorCode, component: 'error-middleware' },
  //   });
  // }

  // ─── Client response (always safe) ─────────────────────────────────
  const errorData = err instanceof ApiError ? err.metadata : null;
  const response = ApiResponse.error(clientMessage, errorCode, errorData, traceId);

  // Send response
  res.status(statusCode).json(response);
}

module.exports = errorMiddleware;
