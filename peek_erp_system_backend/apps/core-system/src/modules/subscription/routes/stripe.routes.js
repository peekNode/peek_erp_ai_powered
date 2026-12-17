'use strict';

const express = require('express');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');
const StripeController = require('../controllers/stripe.controller');

const router = express.Router();

// Authenticated (owner/admin/super_admin) creates a checkout session
router.post(
  '/checkout',
  requireRoleType('super_admin', 'owner'),
  StripeController.createCheckoutSession,
);

// Public webhook. The signature is checked on req.rawBody, which app.js keeps
router.post('/webhook', StripeController.webhook);

module.exports = router;
