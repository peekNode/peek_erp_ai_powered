const { rpcRequest } = require('../messaging/rpc-client');
const logger = require('../globals/logger');
const response = require('../utils/response');

function rpcMiddleware(routeConfig) {
  return async (req, res, next) => {
    try {
      if (!routeConfig?.rpc) return next();

      const payload = {
        body: req.body,
        params: req.params,
        query: req.query,
        user: req.user,
        context: req.context,
      };

      const result = await rpcRequest(routeConfig.rpc.pattern, payload, {
        timeout: routeConfig.rpc.timeout || 5000,
        retries: routeConfig.rpc.retries || 2,
        correlationId: req.correlationId,
      });

      return response.success(res, req, result);
    } catch (err) {
      logger.error('❌ RPC request failed', {
        pattern: routeConfig?.rpc?.pattern,
        error: err.message,
        correlationId: req.correlationId,
        requestId: req.requestId,
        serviceName: 'api-gateway',
      });

      return next({
        status: 502,
        code: 'DOWNSTREAM_RPC_ERROR',
        message: 'Service unavailable',
        details: { pattern: routeConfig?.rpc?.pattern },
      });
    }
  };
}

module.exports = rpcMiddleware;
