'use strict';

/**
 * Token Routes
 * Base: /cs/api/v1/tokens
 *
 * POST   /             → Create token         [any authenticated user]
 * GET    /             → List own tokens       [any authenticated user]
 * GET    /:uuid        → Get token details     [any authenticated user]
 * PATCH  /:uuid        → Update token metadata [any authenticated user]
 * POST   /:uuid/revoke → Revoke token          [any authenticated user]
 * DELETE /:uuid        → Soft-delete token     [any authenticated user]
 * POST   /validate     → Validate raw token    [system, super_admin only — internal]
 *
 * NOTE: All write operations enforce ownership at the service layer.
 *       Users can only manage their own tokens.
 *       super_admin / system can manage any token.
 */

const express = require('express');
const router = express.Router();
const TokenController = require('../controllers/token.controller');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');

/**
 * @swagger
 * tags:
 *   - name: API Tokens
 *     description: >
 *       Manage long-lived API Keys, Personal Access Tokens, and System Integration Tokens.
 *       These are NOT authentication tokens — JWT/session tokens are handled by the auth module.
 */

// ── IMPORTANT: /validate must be registered BEFORE /:uuid to avoid path collision ──

/**
 * POST /validate — Internal service endpoint.
 * Restricted to system and super_admin roles only.
 */
router.post('/validate', requireRoleType('system', 'super_admin'), TokenController.validate);

// ── Standard CRUD endpoints (any authenticated user — ownership enforced in service) ──

router.post('/', TokenController.create);
router.get('/', TokenController.list);
router.get('/:uuid', TokenController.getOne);
router.patch('/:uuid', TokenController.update);
router.post('/:uuid/revoke', TokenController.revoke);
router.delete('/:uuid', TokenController.remove);

module.exports = router;
