'use strict';

/**
 * Card Routes
 * Base: /cs/api/v1/cards
 *
 * POST   /                    → Add card              [owner, super_admin]
 * GET    /                    → List cards (business)  [owner, super_admin, admin]
 * PATCH  /:uuid/default       → Set default card       [owner, super_admin]
 * PATCH  /:uuid/toggle-active → Activate/deactivate    [owner, super_admin]
 * DELETE /:uuid               → Soft delete card       [owner, super_admin]
 */

const express = require('express');
const router = express.Router();
const CardController = require('../controllers/card.controller');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');

/**
 * @swagger
 * tags:
 *   - name: Cards
 *     description: Payment card management (provider tokens only — no raw card data)
 */

// ── Read operations ───────────────────────────────────────────────────────────
router.get('/', requireRoleType('super_admin', 'admin', 'owner'), CardController.list);

// ── Write / Action operations ─────────────────────────────────────────────────
router.post('/', requireRoleType('super_admin', 'owner'), CardController.add);

router.patch('/:uuid/default', requireRoleType('super_admin', 'owner'), CardController.setDefault);

router.patch(
  '/:uuid/toggle-active',
  requireRoleType('super_admin', 'owner'),
  CardController.toggleActive,
);

router.delete('/:uuid', requireRoleType('super_admin', 'owner'), CardController.remove);

module.exports = router;
