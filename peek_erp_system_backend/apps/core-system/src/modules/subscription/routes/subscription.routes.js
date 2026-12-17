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

const platform = requireRoleType('super_admin', 'admin');
const billing = requireRoleType('super_admin', 'admin', 'owner');

// ── Read operations ───────────────────────────────────────────────────────────
router.get('/active', billing, SubscriptionController.getActive);
// State, limits and usage: the banner and the subscription page
router.get('/summary', billing, SubscriptionController.getSummary);
// Every business with its state
router.get('/overview', platform, SubscriptionController.getOverview);
router.get('/', billing, SubscriptionController.listByBusiness);

// ── The business itself: stop, or take the stop back ──────────────────────────
router.patch('/:uuid/cancel', requireRoleType('super_admin', 'owner'), SubscriptionController.cancel);
router.patch('/:uuid/resume', requireRoleType('super_admin', 'owner'), SubscriptionController.resume);

// ── Whatever gives access without a checked payment: super admin only ─────────
router.post('/', requireRoleType('super_admin'), SubscriptionController.create);
router.patch('/:uuid/upgrade', requireRoleType('super_admin'), SubscriptionController.change);
router.post('/:uuid/renew', requireRoleType('super_admin'), SubscriptionController.renew);

module.exports = router;
