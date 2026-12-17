'use strict';

/**
 * Subscription Plan Routes
 * Base: /cs/api/v1/subscription-plans
 *
 * POST   /         → Create plan      [super_admin]
 * GET    /         → List plans        [super_admin, admin, owner]
 * GET    /public   → Plans on offer   [everybody, for the website]
 * GET    /:uuid    → Get plan          [super_admin, admin, owner]
 * PATCH  /:uuid    → Update plan       [super_admin]
 * DELETE /:uuid    → Soft delete plan  [super_admin]
 */

const express = require('express');
const router = express.Router();
const SubscriptionPlanController = require('../controllers/subscriptionPlan.controller');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');

// ── Write operations (SUPER_ADMIN only) ──────────────────────────────────────

/**
 * @swagger
 * tags:
 *   - name: Subscription Plans
 *     description: Manage billing plan definitions
 */
router.post('/', requireRoleType('super_admin'), SubscriptionPlanController.create);
router.patch('/:uuid', requireRoleType('super_admin'), SubscriptionPlanController.update);
router.delete('/:uuid', requireRoleType('super_admin'), SubscriptionPlanController.remove);

// ── Website, without a login; before /:uuid ──────────────────────────────────
router.get('/public', SubscriptionPlanController.listPublic);

// ── Read operations (super_admin, admin, owner) ───────────────────────────────
router.get('/', requireRoleType('super_admin', 'admin', 'owner'), SubscriptionPlanController.list);
router.get(
  '/:uuid',
  requireRoleType('super_admin', 'admin', 'owner'),
  SubscriptionPlanController.getOne,
);

module.exports = router;
