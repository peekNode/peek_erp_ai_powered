/**
 * Middleware to ensure requests only come from the API Gateway.
 *
 * @param {Request} req
 * @param {Response} res
 * @param {NextFunction} next
 */
function gatewayGuard(req, res, next) {
  const gatewaySecret = req.headers['x-gateway-secret'];
  const testSecret = 'peek-erp-test-secret-2025';
  const expectedSecret =
    process.env.NODE_ENV === 'test' ? testSecret : process.env.GATEWAY_SECRET || 'default-secret';

  // Allow health checks and other internal requests if needed
  if (req.path === '/health') {
    return next();
  }

  if (!gatewaySecret || gatewaySecret !== expectedSecret) {
    return res.status(403).json({
      success: false,
      code: 'FORBIDDEN_DIRECT_ACCESS',
      message: 'Direct access to this service is prohibited. Please use the API Gateway.',
    });
  }

  next();
}

module.exports = gatewayGuard;
