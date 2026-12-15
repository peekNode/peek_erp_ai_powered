const express = require('express');
const router = express.Router();
const CategoryController = require('../controllers/category.controller');
const DefinitionController = require('../controllers/definition.controller');
const ValueController = require('../controllers/value.controller');
const { requirePermission } = require('../../../middlewares/rbac.middleware');

// ── Categories ──────────────────────────────────────────────────────────────
router.post(
  '/categories',
  requirePermission('SETTINGS:CATEGORY:CREATE'),
  CategoryController.create,
);
router.get('/categories', requirePermission('SETTINGS:CATEGORY:READ'), CategoryController.list);
router.get(
  '/categories/:uuid',
  requirePermission('SETTINGS:CATEGORY:READ'),
  CategoryController.getOne,
);
router.patch(
  '/categories/:uuid',
  requirePermission('SETTINGS:CATEGORY:UPDATE'),
  CategoryController.update,
);
router.delete(
  '/categories/:uuid',
  requirePermission('SETTINGS:CATEGORY:DELETE'),
  CategoryController.delete,
);

// ── Definitions ─────────────────────────────────────────────────────────────
router.post(
  '/definitions',
  requirePermission('SETTINGS:DEFINITION:CREATE'),
  DefinitionController.create,
);
router.get(
  '/definitions',
  requirePermission('SETTINGS:DEFINITION:READ'),
  DefinitionController.list,
);
router.get(
  '/definitions/:uuid/audit-logs',
  requirePermission('SETTINGS:DEFINITION:READ'),
  DefinitionController.auditLogs,
);
router.get(
  '/definitions/:uuid',
  requirePermission('SETTINGS:DEFINITION:READ'),
  DefinitionController.getOne,
);
router.patch(
  '/definitions/:uuid',
  requirePermission('SETTINGS:DEFINITION:UPDATE'),
  DefinitionController.update,
);
router.delete(
  '/definitions/:uuid',
  requirePermission('SETTINGS:DEFINITION:DELETE'),
  DefinitionController.delete,
);

// ── Values (Overrides & Precedence) ────────────────────────────────────────
router.get('/effective', requirePermission('SETTINGS:VALUE:READ'), ValueController.getEffective);
router.get('/all-effective', requirePermission('SETTINGS:VALUE:READ'), ValueController.getAll);

router.patch(
  '/business',
  requirePermission('SETTINGS:BUSINESS:UPDATE'),
  ValueController.updateBusiness,
);
router.patch('/branch', requirePermission('SETTINGS:BRANCH:UPDATE'), ValueController.updateBranch);
router.patch('/user', requirePermission('SETTINGS:USER:UPDATE'), ValueController.updateUser);

module.exports = router;
