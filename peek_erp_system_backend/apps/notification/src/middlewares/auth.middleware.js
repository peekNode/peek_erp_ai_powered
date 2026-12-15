const jwt = require('jsonwebtoken');
const ApiError = require('../utils/ApiError');

const authMiddleware = (req, res, next) => {
  // 1. Allow bypass if valid x-gateway-secret is present (internal triggers)
  const gatewaySecret = req.headers['x-gateway-secret'];
  const testSecret = 'peek-erp-test-secret-2025';
  const expectedSecret =
    process.env.NODE_ENV === 'test' ? testSecret : process.env.GATEWAY_SECRET || 'test-secret';

  if (gatewaySecret && gatewaySecret === expectedSecret) {
    const userUuid = req.headers['x-user-uuid'];
    const userRolesRaw = req.headers['x-user-roles'];

    if (userUuid) {
      // 🧑 Proxied request from Gateway (authenticated user)
      let parsedRoles = [];
      try {
        if (userRolesRaw) parsedRoles = JSON.parse(userRolesRaw);
      } catch (e) {}

      req.user = {
        sub: userUuid,
        uuid: userUuid,
        user_uuid: userUuid,
        roles: parsedRoles,
        isSystem: false,
      };
    } else {
      // 🤖 Internal service-to-service call without a specific user context
      req.user = {
        sub: 'system',
        uuid: 'system',
        roles: ['SYSTEM', 'SUPER_ADMIN'],
        isSystem: true,
      };
    }
    return next();
  }

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw ApiError.unauthorized('Missing or invalid authorization token');
    }

    const token = authHeader.split(' ')[1];
    const secret = process.env.JWT_SECRET || 'supersecret';

    const decoded = jwt.verify(token, secret);
    req.user = decoded;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(ApiError.unauthorized('Token expired'));
    }
    return next(ApiError.unauthorized('Authentication failed'));
  }
};

module.exports = authMiddleware;
