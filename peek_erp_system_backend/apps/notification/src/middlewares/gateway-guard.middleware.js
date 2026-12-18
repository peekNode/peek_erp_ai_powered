const crypto = require('crypto');

/**
 * The secret the gateway sends. On the server (production) it must be set: without it every
 * request is refused, instead of accepting a default that is known from the source code.
 */
function expectedGatewaySecret() {
  if (process.env.NODE_ENV === 'test') return 'peek-erp-test-secret-2025';
  if (process.env.GATEWAY_SECRET) return process.env.GATEWAY_SECRET;
  return process.env.NODE_ENV === 'production' ? null : 'default-secret';
}

/** Compares without revealing through the time taken how much of the secret was right */
function sameSecret(given, expected) {
  if (!given || !expected) return false;
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Middleware to ensure requests only come from the API Gateway.
 *
 * @param {Request} req
 * @param {Response} res
 * @param {NextFunction} next
 */
function gatewayGuard(req, res, next) {
  const gatewaySecret = req.headers['x-gateway-secret'];
  const expectedSecret = expectedGatewaySecret();

  // Allow health checks and other internal requests if needed
  if (req.path === '/health') {
    return next();
  }

  if (!sameSecret(gatewaySecret, expectedSecret)) {
    return res.status(403).json({
      success: false,
      code: 'FORBIDDEN_DIRECT_ACCESS',
      message: 'Direct access to this service is prohibited. Please use the API Gateway.',
    });
  }

  next();
}

module.exports = gatewayGuard;
module.exports.sameSecret = sameSecret;
module.exports.expectedGatewaySecret = expectedGatewaySecret;
