'use strict';

/**
 * Subscription Routes
 * Base: /cs/api/v1/subscriptions
 *
 * POST   /                      → Create subscription      [owner, super_admin, admin]
 * GET    /                      → List by business_id      [owner, super_admin, admin]
 * GET    /active                → Get active subscription  [owner, super_admin, admin]
 * PATCH  /:uuid/upgrade         → Upgrade/downgrade plan   [owner, super_admin]
 * PATCH  /:uuid/cancel          → Cancel subscription      [owner, super_admin]
 * PATCH  /:uuid/resume          → Resume subscription      [owner, super_admin]
 */

const express = require('express');
const router = express.Router();
const SubscriptionController = require('../controllers/subscription.controller');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');

/**
 * @swagger
 * tags:
 *   - name: Subscriptions
 *     description: Business subscription lifecycle management
 */

// ── Read operations ───────────────────────────────────────────────────────────
router.get(
  '/active',
  requireRoleType('super_admin', 'admin', 'owner'),
  SubscriptionController.getActive,
);

router.get(
  '/',
  requireRoleType('super_admin', 'admin', 'owner'),
  SubscriptionController.listByBusiness,
);

// ── Write operations ──────────────────────────────────────────────────────────
router.post('/', requireRoleType('super_admin', 'admin', 'owner'), SubscriptionController.create);

router.patch(
  '/:uuid/upgrade',
  requireRoleType('super_admin', 'owner'),
  SubscriptionController.upgradeDowngrade,
);

router.patch(
  '/:uuid/cancel',
  requireRoleType('super_admin', 'owner'),
  SubscriptionController.cancel,
);

router.patch(
  '/:uuid/resume',
  requireRoleType('super_admin', 'owner'),
  SubscriptionController.resume,
);

module.exports = router;
