'use strict';

const express = require('express');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');
const StripeController = require('../controllers/stripe.controller');

const router = express.Router();

// Authenticated (owner/admin/super_admin) creates a checkout session
router.post(
  '/checkout',
  requireRoleType('super_admin', 'admin', 'owner'),
  express.json(),
  StripeController.createCheckoutSession,
);

// Public webhook (must be raw)
router.post('/webhook', express.raw({ type: 'application/json' }), StripeController.webhook);

module.exports = router;
