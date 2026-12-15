// src/middlewares/requestLogger.middleware.js

function requestLogger(req, res, next) {
  global.logger.info(`[REQ] ${req.method} ${req.originalUrl} - ${req.ip}`);
  next();
}

module.exports = requestLogger;
