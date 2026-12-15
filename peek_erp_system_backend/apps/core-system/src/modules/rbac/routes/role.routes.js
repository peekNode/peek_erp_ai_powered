const express = require('express');
const RoleController = require('../controllers/role.controller');
const PermissionController = require('../controllers/permission.controller');
const RoleValidator = require('../validators/role.validator');
const PermissionGroupController = require('../controllers/permission-group.controller');
const PermissionGroupValidator = require('../validators/permission-group.validator');
const { requirePermission } = require('../../../middlewares/rbac.middleware');

const router = express.Router();

// ── Roles CRUD ─────────────────────────────────────────────────────────────

/**
 * @route   POST /cs/api/v1/roles
 * @desc    Create a new role
 * @access  ROLE:ROLE:CREATE
 */
router.post('/', requirePermission('BACKEND:ADMINISTRATION:ROLE:CREATE'), (req, res, next) => {
  try {
    RoleValidator.validateCreate(req.body);
    return RoleController.create(req, res, next);
  } catch (err) {
    next(err);
  }
});

/**
 * @route   GET /cs/api/v1/roles
 * @desc    List all roles visible to the actor
 * @access  ROLE:ROLE:LIST
 */
router.get('/', requirePermission('BACKEND:ADMINISTRATION:ROLE:LIST'), RoleController.list);

/**
 * @route   GET /cs/api/v1/roles/:uuid
 * @desc    Get a single role with its permissions
 * @access  ROLE:ROLE:READ
 */
router.get('/:uuid', requirePermission('BACKEND:ADMINISTRATION:ROLE:READ'), (req, res, next) => {
  try {
    RoleValidator.validateUuid(req.params.uuid, 'role uuid');
    return RoleController.getOne(req, res, next);
  } catch (err) {
    next(err);
  }
});

/**
 * @route   PATCH /cs/api/v1/roles/:uuid
 * @desc    Update a role (name, description, is_active)
 * @access  ROLE:ROLE:UPDATE
 */
router.patch(
  '/:uuid',
  requirePermission('BACKEND:ADMINISTRATION:ROLE:UPDATE'),
  (req, res, next) => {
    try {
      RoleValidator.validateUuid(req.params.uuid, 'role uuid');
      RoleValidator.validateUpdate(req.body);
      return RoleController.update(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @route   DELETE /cs/api/v1/roles/:uuid
 * @desc    Soft-delete a role
 * @access  ROLE:ROLE:DELETE
 */
router.delete(
  '/:uuid',
  requirePermission('BACKEND:ADMINISTRATION:ROLE:DELETE'),
  (req, res, next) => {
    try {
      RoleValidator.validateUuid(req.params.uuid, 'role uuid');
      return RoleController.remove(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @route   PATCH /cs/api/v1/roles/:uuid/reactivate
 * @desc    Reactivate a soft-deleted role
 * @access  ROLE:ROLE:UPDATE
 */
router.patch(
  '/:uuid/reactivate',
  requirePermission('BACKEND:ADMINISTRATION:ROLE:UPDATE'),
  (req, res, next) => {
    try {
      RoleValidator.validateUuid(req.params.uuid, 'role uuid');
      return RoleController.reactivate(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @route   GET /cs/api/v1/roles/:uuid/permissions
 * @desc    Get all permissions assigned to a role
 * @access  ROLE:ROLE:READ
 */
router.get(
  '/:uuid/permissions',
  requirePermission('BACKEND:ADMINISTRATION:ROLE:READ'),
  (req, res, next) => {
    try {
      RoleValidator.validateUuid(req.params.uuid, 'role uuid');
      return PermissionController.getRolePermissions(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @route   POST /cs/api/v1/roles/:uuid/permissions
 * @desc    Assign permissions to a role
 * @access  ROLE_PERMISSION:ASSIGN
 */
router.post(
  '/:uuid/permissions',
  requirePermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:ASSIGN'),
  (req, res, next) => {
    try {
      RoleValidator.validateUuid(req.params.uuid, 'role uuid');
      return PermissionController.assignToRole(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @route   DELETE /cs/api/v1/roles/:uuid/permissions
 * @desc    Revoke permissions from a role
 * @access  ROLE_PERMISSION:REVOKE
 */
router.delete(
  '/:uuid/permissions',
  requirePermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:REVOKE'),
  (req, res, next) => {
    try {
      RoleValidator.validateUuid(req.params.uuid, 'role uuid');
      return PermissionController.revokeFromRole(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @route   GET /cs/api/v1/roles/:uuid/permission-groups
 * @desc    Get permission groups assigned to a role
 * @access  ROLE:READ
 */
router.get(
  '/:uuid/permission-groups',
  requirePermission(
    ['BACKEND:ADMINISTRATION:PERMISSION:READ', 'BACKEND:ADMINISTRATION:ROLE:READ'],
    { mode: 'any' },
  ),
  (req, res, next) => {
    try {
      RoleValidator.validateUuid(req.params.uuid, 'role uuid');
      req.params.roleUuid = req.params.uuid;
      return PermissionGroupController.getRoleGroups(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @route   POST /cs/api/v1/roles/:uuid/permission-groups
 * @desc    Assign a permission group to a role
 * @access  ROLE_PERMISSION:ASSIGN
 */
router.post(
  '/:uuid/permission-groups',
  requirePermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:ASSIGN'),
  (req, res, next) => {
    try {
      RoleValidator.validateUuid(req.params.uuid, 'role uuid');
      PermissionGroupValidator.validateRoleGroupAssign(req.body);
      req.params.roleUuid = req.params.uuid;
      return PermissionGroupController.assignToRole(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @route   DELETE /cs/api/v1/roles/:uuid/permission-groups/:groupUuid
 * @desc    Remove a permission group from a role
 * @access  ROLE_PERMISSION:REVOKE
 */
router.delete(
  '/:uuid/permission-groups/:groupUuid',
  requirePermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:REVOKE'),
  (req, res, next) => {
    try {
      RoleValidator.validateUuid(req.params.uuid, 'role uuid');
      PermissionGroupValidator.validateUuid(req.params.groupUuid, 'group uuid');
      req.params.roleUuid = req.params.uuid;
      return PermissionGroupController.removeFromRole(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

module.exports = router;
