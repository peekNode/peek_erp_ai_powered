const logger = require('../globals/logger');

function contextMiddleware(req, res, next) {
  try {
    // Prefer context from headers (RabbitMQ propagation)
    if (req.headers['x-user-context']) {
      try {
        req.context = JSON.parse(req.headers['x-user-context']);
        return next();
      } catch (err) {
        logger.warn('Invalid x-user-context header', {
          correlationId: req.correlationId,
        });
      }
    }

    // Fallback: derive from req.user
    if (req.user) {
      req.context = {
        userId: req.user.id,
        roles: req.user.roles,
        permissions: req.user.permissions,
        fromToken: true,
      };
    } else {
      req.context = null;
    }

    next();
  } catch (err) {
    logger.error('Context middleware error', {
      error: err.message,
      correlationId: req.correlationId,
    });

    req.context = null;
    next();
  }
}

module.exports = contextMiddleware;
