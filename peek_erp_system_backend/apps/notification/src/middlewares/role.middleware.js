const ApiError = require('../utils/ApiError');

/**
 * Restrict access to specific roles.
 * @param {Array<string>} roles - Allowed roles e.g. ['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER']
 */
const requireRole = (roles = []) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        throw ApiError.forbidden('User context is missing');
      }

      // Check for plural roles first (standard for gateway) then singular role
      const userRoles = req.user.roles || (req.user.role ? [req.user.role] : []);

      if (userRoles.length === 0) {
        throw ApiError.forbidden('User role is missing or undefined');
      }

      // Check if any of user's roles are in the allowed list (case-insensitive)
      const hasPermission = roles.some((role) =>
        userRoles.some((uRole) => uRole.toUpperCase() === role.toUpperCase()),
      );

      if (!hasPermission) {
        throw ApiError.forbidden(
          `Required roles [${roles.join(', ')}] not found in user roles [${userRoles.join(', ')}]`,
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

module.exports = requireRole;
