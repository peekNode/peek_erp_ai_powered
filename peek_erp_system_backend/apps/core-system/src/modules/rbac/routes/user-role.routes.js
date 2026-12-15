const express = require('express');
const UserRoleController = require('../controllers/user-role.controller');
const UserRoleValidator = require('../validators/user-role.validator');
const { requirePermission } = require('../../../middlewares/rbac.middleware');

const router = express.Router();

/**
 * @route   GET /cs/api/v1/user-roles
 * @desc    List role assignments visible to the caller
 * @query   user_uuid|userId, role_uuid|roleId, branch_uuid|branchId (all optional)
 * @access  USER_ROLE:USER_ROLE:READ
 */
router.get('/', requirePermission('USER_ROLE:USER_ROLE:READ'), (req, res, next) => {
  try {
    req.filters = UserRoleValidator.validateListQuery(req.query);
    return UserRoleController.list(req, res, next);
  } catch (err) {
    next(err);
  }
});

/**
 * @route   POST /cs/api/v1/user-roles
 * @desc    Assign a role to a user
 * @body    target_user_uuid|userId, role_uuid|roleId, branch_uuid|branchId?, expires_at?
 * @access  USER_ROLE:USER_ROLE:ASSIGN
 */
router.post('/', requirePermission('USER_ROLE:USER_ROLE:ASSIGN'), (req, res, next) => {
  try {
    req.body = UserRoleValidator.normalizeAssign(req.body);
    UserRoleValidator.validateAssign(req.body);
    return UserRoleController.assign(req, res, next);
  } catch (err) {
    next(err);
  }
});

/**
 * @route   DELETE /cs/api/v1/user-roles
 * @desc    Revoke a role from a user
 * @access  USER_ROLE:USER_ROLE:REVOKE
 */
router.delete('/', requirePermission('USER_ROLE:USER_ROLE:REVOKE'), (req, res, next) => {
  try {
    UserRoleValidator.validateRevoke(req.body);
    return UserRoleController.revoke(req, res, next);
  } catch (err) {
    next(err);
  }
});

/**
 * @route   GET /cs/api/v1/user-roles/me
 * @desc    Get current user's roles and effective permissions
 * @access  Authenticated
 */
router.get('/me', UserRoleController.getMyRoles);

/**
 * @route   GET /cs/api/v1/user-roles/:userUuid
 * @desc    Get all roles assigned to a specific user
 * @access  USER_ROLE:USER_ROLE:READ
 */
router.get(
  '/:userUuid',
  requirePermission('USER_ROLE:USER_ROLE:READ'),
  UserRoleController.getUserRoles,
);

/**
 * @route   DELETE /cs/api/v1/user-roles/:uuid
 * @desc    Revoke a role assignment by its uuid
 * @access  USER_ROLE:USER_ROLE:REVOKE
 */
router.delete('/:uuid', requirePermission('USER_ROLE:USER_ROLE:REVOKE'), (req, res, next) => {
  try {
    UserRoleValidator.validateUuidParam(req.params.uuid);
    return UserRoleController.revokeById(req, res, next);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
