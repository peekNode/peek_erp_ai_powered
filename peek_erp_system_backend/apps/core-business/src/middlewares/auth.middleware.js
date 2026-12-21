const ApiError = require('../utils/ApiError');
const logger = require('../globals/logger');
const { parseBranchScope, runWithRequestContext } = require('../utils/requestContext');

// List endpoints whose query schema accepts branch_id: default it to the caller's branch
const BRANCH_FILTERED_GETS = ['/cb/api/v1/inventory', '/cb/api/v1/analytics'];

/**
 * Authentication Middleware
 *
 * Verifies and extracts the User context passed from the API Gateway.
 * It expects headers like 'x-user-uuid', 'x-business-id', 'x-branch-id'
 * and requires that 'x-business-id' is present for tenant isolation.
 */
const requireAuth = (req, res, next) => {
  try {
    const userUuid = req.headers['x-user-uuid'];
    const businessId = req.headers['x-business-id'];
    const branchId = req.headers['x-branch-id'];
    const roles = req.headers['x-user-roles'];

    if (!userUuid || !businessId) {
      logger.warn(`Missing auth context: user=${userUuid}, business=${businessId}`);
      throw ApiError.unauthorized('Missing authentication or business context. Please log in.');
    }

    // Branch scope is set by the gateway business-access guard (null = all branches)
    const branchScope = parseBranchScope(req.headers['x-branch-scope']);

    // Attach to request for controllers and services
    req.user = {
      user_uuid: userUuid,
      business_id: businessId,
      branch_id: branchId || null,
      branch_scope: branchScope,
      roles: roles ? JSON.parse(roles) : [],
    };

    if (
      branchScope &&
      req.method === 'GET' &&
      !req.query.branch_id &&
      BRANCH_FILTERED_GETS.some((p) => req.originalUrl.startsWith(p))
    ) {
      // Express 5 re-parses req.query on every access, so assigning to it is silently lost
      // and the caller would see every branch. Replace the property instead.
      Object.defineProperty(req, 'query', {
        value: { ...req.query, branch_id: req.user.branch_id || branchScope[0] },
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }

    runWithRequestContext({ branchScope, roles: req.user.roles }, () => next());
  } catch (error) {
    next(error);
  }
};

module.exports = requireAuth;
