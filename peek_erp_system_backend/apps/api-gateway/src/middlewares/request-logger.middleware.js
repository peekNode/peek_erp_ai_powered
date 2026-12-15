const logger = require('../globals/logger');

function requestLogger(req, res, next) {
  const start = Date.now();

  try {
    logger.info('Incoming request', {
      method: req.method,
      url: req.originalUrl,
      correlationId: req.correlationId,
      requestId: req.requestId,
      serviceName: 'api-gateway',
      ip: req.ip,
    });

    res.on('finish', () => {
      const duration = Date.now() - start;

      logger.info('Request completed', {
        method: req.method,
        url: req.originalUrl,
        status: res.statusCode,
        duration,
        correlationId: req.correlationId,
        requestId: req.requestId,
        serviceName: 'api-gateway',
      });
    });

    next();
  } catch (err) {
    logger.error('Request logger error', {
      error: err.message,
      correlationId: req.correlationId,
    });
    next(); // never block request
  }
}

module.exports = requestLogger;
