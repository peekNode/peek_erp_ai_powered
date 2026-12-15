const logger = require('../globals/logger');
const response = require('../utils/response');

// eslint-disable-next-line no-unused-vars
function errorMiddleware(err, req, res, next) {
  try {
    const status = err.status || 500;
    const message = status === 500 ? 'Internal Server Error' : err.message;

    logger.error('Unhandled error', {
      status,
      message: err.message,
      stack: err.stack,
      correlationId: req.correlationId,
      requestId: req.requestId,
      serviceName: 'api-gateway',
      code: err.code || 'GATEWAY_ERROR',
      details: err.details || null,
    });

    if (!res.headersSent) {
      return response.error(
        res,
        req,
        status,
        message,
        { code: err.code || 'GATEWAY_ERROR' },
        err.details || null,
      );
    }
  } catch (e) {
    // LAST fallback — never crash
    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        error: {
          code: 'CRITICAL_GATEWAY_FAILURE',
          message: 'Critical gateway failure',
        },
        meta: {
          correlationId: req?.correlationId || null,
          requestId: req?.requestId || null,
          serviceName: 'api-gateway',
        },
      });
    }
  }
}

module.exports = errorMiddleware;
