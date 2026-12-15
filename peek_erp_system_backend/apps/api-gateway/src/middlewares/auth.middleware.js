const jwt = require('jsonwebtoken');
const logger = require('../globals/logger');
const security = require('../config/security');
const response = require('../utils/response');

function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      req.user = null;
      return next();
    }

    const [scheme, token] = authHeader.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return response.error(res, req, 401, 'Invalid authorization header', {
        code: 'INVALID_AUTH_HEADER',
      });
    }

    try {
      const verifyOptions = {};
      if (security.jwt.issuer) verifyOptions.issuer = security.jwt.issuer;
      if (security.jwt.audience) verifyOptions.audience = security.jwt.audience;
      const payload = jwt.verify(token, security.jwt.secret, verifyOptions);

      req.user = {
        id: payload?.sub,
        roles: payload?.roles || [],
        permissions: payload?.permissions || [],
        jwtRaw: token,
      };

      return next();
    } catch (err) {
      logger.warn('JWT decode failed', {
        error: err.message,
        correlationId: req.correlationId,
      });

      return response.error(res, req, 401, 'Invalid token', {
        code: 'INVALID_TOKEN',
      });
    }
  } catch (err) {
    logger.error('Auth middleware error', {
      error: err.message,
      correlationId: req.correlationId,
    });

    return response.error(res, req, 500, 'Authentication failed', {
      code: 'AUTH_MIDDLEWARE_ERROR',
    });
  }
}

module.exports = authMiddleware;
