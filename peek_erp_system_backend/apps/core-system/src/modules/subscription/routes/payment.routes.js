'use strict';

/**
 * Payment Routes
 * Base: /cs/api/v1/payments
 *
 * POST   /               → Create payment         [owner, super_admin, admin]
 * GET    /               → Get payment history     [owner, super_admin, admin]
 * GET    /:uuid           → Get payment by UUID    [owner, super_admin, admin]
 * POST   /:uuid/refund   → Refund payment          [owner, super_admin]
 * PATCH  /:uuid/attach   → Attach to subscription  [super_admin]
 */

const express = require('express');
const router = express.Router();
const PaymentController = require('../controllers/payment.controller');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');

/**
 * @swagger
 * tags:
 *   - name: Payments
 *     description: Payment creation, history, and refunds
 */

// ── Read operations ───────────────────────────────────────────────────────────
router.get('/', requireRoleType('super_admin', 'admin', 'owner'), PaymentController.getHistory);

router.get('/:uuid', requireRoleType('super_admin', 'admin', 'owner'), PaymentController.getOne);

// ── Write / Action operations ─────────────────────────────────────────────────
// A business pays by bank transfer or Stripe; only the platform records payments by hand
router.post('/', requireRoleType('super_admin'), PaymentController.create);

router.post('/:uuid/refund', requireRoleType('super_admin'), PaymentController.refund);

router.patch('/:uuid/attach', requireRoleType('super_admin'), PaymentController.attach);

module.exports = router;
