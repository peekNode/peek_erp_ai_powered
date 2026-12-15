const express = require('express');
const PermissionGroupController = require('../controllers/permission-group.controller');
const PermissionGroupValidator = require('../validators/permission-group.validator');
const { requirePermission } = require('../../../middlewares/rbac.middleware');

const router = express.Router();

// ── Create Group ────────────────────────────────────────────────────────────
router.post(
  '/',
  requirePermission(
    ['BACKEND:ADMINISTRATION:PERMISSION:CREATE', 'BACKEND:ADMINISTRATION:ROLE_PERMISSION:ASSIGN'],
    { mode: 'any' },
  ),
  (req, res, next) => {
    try {
      PermissionGroupValidator.validateCreate(req.body);
      return PermissionGroupController.create(req, res, next);
    } catch (error) {
      return next(error);
    }
  },
);

// ── List Groups ──────────────────────────────────────────────────────────────
router.get(
  '/',
  requirePermission('BACKEND:ADMINISTRATION:PERMISSION:LIST'),
  PermissionGroupController.list,
);

// ── Get One Group ────────────────────────────────────────────────────────────
router.get(
  '/:uuid',
  requirePermission('BACKEND:ADMINISTRATION:PERMISSION:READ'),
  (req, res, next) => {
    try {
      PermissionGroupValidator.validateUuid(req.params.uuid, 'group uuid');
      return PermissionGroupController.getOne(req, res, next);
    } catch (error) {
      return next(error);
    }
  },
);

// ── Update Group ─────────────────────────────────────────────────────────────
router.patch(
  '/:uuid',
  requirePermission('BACKEND:ADMINISTRATION:PERMISSION:UPDATE'),
  (req, res, next) => {
    try {
      PermissionGroupValidator.validateUuid(req.params.uuid, 'group uuid');
      PermissionGroupValidator.validateUpdate(req.body);
      return PermissionGroupController.update(req, res, next);
    } catch (error) {
      return next(error);
    }
  },
);

// ── Delete Group ─────────────────────────────────────────────────────────────
router.delete(
  '/:uuid',
  requirePermission('BACKEND:ADMINISTRATION:PERMISSION:DELETE'),
  (req, res, next) => {
    try {
      PermissionGroupValidator.validateUuid(req.params.uuid, 'group uuid');
      return PermissionGroupController.remove(req, res, next);
    } catch (error) {
      return next(error);
    }
  },
);

// ── Add Permission to Group ──────────────────────────────────────────────────
router.post(
  '/:uuid/permissions',
  requirePermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:ASSIGN'),
  (req, res, next) => {
    try {
      PermissionGroupValidator.validateUuid(req.params.uuid, 'group uuid');
      PermissionGroupValidator.validatePermissionLink(req.body);
      return PermissionGroupController.addPermission(req, res, next);
    } catch (error) {
      return next(error);
    }
  },
);

// ── Remove Permission from Group ─────────────────────────────────────────────
router.delete(
  '/:uuid/permissions/:permissionUuid',
  requirePermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:REVOKE'),
  (req, res, next) => {
    try {
      PermissionGroupValidator.validateUuid(req.params.uuid, 'group uuid');
      PermissionGroupValidator.validateUuid(req.params.permissionUuid, 'permission uuid');
      return PermissionGroupController.removePermission(req, res, next);
    } catch (error) {
      return next(error);
    }
  },
);

module.exports = router;
