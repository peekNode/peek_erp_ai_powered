const express = require('express');
const PermissionController = require('../controllers/permission.controller');
const PermissionValidator = require('../validators/permission.validator');
const { requirePermission } = require('../../../middlewares/rbac.middleware');

const router = express.Router();

/**
 * @route   POST /cs/api/v1/permissions
 * @desc    Create a new permission
 * @access  PERMISSION:PERMISSION:CREATE
 */
router.post(
  '/',
  requirePermission('BACKEND:ADMINISTRATION:PERMISSION:CREATE'),
  (req, res, next) => {
    try {
      PermissionValidator.validateCreate(req.body);
      return PermissionController.create(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @route   GET /cs/api/v1/permissions
 * @desc    List all permissions
 * @access  PERMISSION:PERMISSION:LIST
 */
router.get(
  '/',
  requirePermission('BACKEND:ADMINISTRATION:PERMISSION:LIST'),
  PermissionController.list,
);

router.patch(
  '/:uuid',
  requirePermission('BACKEND:ADMINISTRATION:PERMISSION:UPDATE'),
  (req, res, next) => {
    try {
      PermissionValidator.validateUuid(req.params.uuid, 'permission uuid');
      PermissionValidator.validateUpdate(req.body);
      return PermissionController.update(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  '/:uuid',
  requirePermission('BACKEND:ADMINISTRATION:PERMISSION:DELETE'),
  (req, res, next) => {
    try {
      PermissionValidator.validateUuid(req.params.uuid, 'permission uuid');
      return PermissionController.remove(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/:uuid/reactivate',
  requirePermission('BACKEND:ADMINISTRATION:PERMISSION:UPDATE'),
  (req, res, next) => {
    try {
      PermissionValidator.validateUuid(req.params.uuid, 'permission uuid');
      return PermissionController.reactivate(req, res, next);
    } catch (err) {
      next(err);
    }
  },
);

module.exports = router;
