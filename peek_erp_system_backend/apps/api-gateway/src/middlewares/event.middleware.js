const { publishEvent } = require('../messaging/publisher');
const logger = require('../globals/logger');
const response = require('../utils/response');

function eventMiddleware(routeConfig) {
  return async (req, res, next) => {
    try {
      if (!routeConfig?.event) return next();

      const payload = {
        body: req.body,
        params: req.params,
        query: req.query,
        user: req.user,
        context: req.context,
      };

      const success = await publishEvent(routeConfig.event.name, payload, {
        correlationId: req.correlationId,
      });

      if (!success) {
        return next({
          status: 502,
          code: 'EVENT_PUBLISH_ERROR',
          message: 'Failed to publish event',
          details: { event: routeConfig.event.name },
        });
      }

      return response.accepted(res, req, 'Event published successfully');
    } catch (err) {
      logger.error('❌ Event middleware failed', {
        event: routeConfig?.event?.name,
        error: err.message,
        correlationId: req.correlationId,
        requestId: req.requestId,
        serviceName: 'api-gateway',
      });

      return next({
        status: 500,
        code: 'EVENT_MIDDLEWARE_ERROR',
        message: 'Internal server error',
        details: { event: routeConfig?.event?.name },
      });
    }
  };
}

module.exports = eventMiddleware;
