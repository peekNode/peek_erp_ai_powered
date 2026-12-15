'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Token Controller
// Handles API Token / PAT management endpoints.
// NOT for authentication tokens (JWT/refresh) — see auth module for those.
// ─────────────────────────────────────────────────────────────────────────────

const ApiResponse = require('../../../utils/ApiResponse');
const TokenService = require('../services/token.service');
const TokenValidator = require('../validators/token.validator');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class TokenController {
  // ─────────────────────────────────────────────────────────────────────
  // POST /cs/api/v1/tokens
  // ─────────────────────────────────────────────────────────────────────

  /**
   * @swagger
   * /cs/api/v1/tokens:
   *   post:
   *     summary: Create a new API token
   *     description: >
   *       Generates a new long-lived API Key or Personal Access Token.
   *       The raw token is returned **only once** in the response and is never stored in plain text.
   *       Store it securely immediately after creation.
   *     tags: [API Tokens]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [name, token_type]
   *             properties:
   *               name:
   *                 type: string
   *                 maxLength: 100
   *                 example: "Production API Key"
   *               description:
   *                 type: string
   *                 maxLength: 255
   *                 example: "Used by the billing service"
   *               token_type:
   *                 type: string
   *                 enum: [api_key, personal_access, others]
   *                 example: api_key
   *               scopes:
   *                 type: array
   *                 items:
   *                   type: string
   *                 example: ["read:invoices", "write:payments"]
   *               expires_at:
   *                 type: string
   *                 format: date-time
   *                 example: "2027-01-01T00:00:00Z"
   *     responses:
   *       201:
   *         description: Token created — raw_token shown ONCE only
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 uuid: { type: string, format: uuid }
   *                 token_id: { type: string, example: "TOK-00001234" }
   *                 raw_token:
   *                   type: string
   *                   example: "tok_TOK-00001234_a8f9c2e1..."
   *                   description: "Shown ONCE only. Store this securely."
   *                 scopes: { type: array, items: { type: string } }
   *                 expires_at: { type: string, format: date-time }
   *                 warning: { type: string }
   *       400:
   *         description: Validation error
   *       403:
   *         description: Insufficient permissions
   */
  static async create(req, res, next) {
    try {
      TokenValidator.validateCreate(req.body);
      const actor = buildActorContext(req);
      const result = await TokenService.createToken(actor, req.body);
      return res.status(201).json(ApiResponse.success(result, 'Token created successfully'));
    } catch (err) {
      next(err);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // GET /cs/api/v1/tokens
  // ─────────────────────────────────────────────────────────────────────

  /**
   * @swagger
   * /cs/api/v1/tokens:
   *   get:
   *     summary: List API tokens for the authenticated user
   *     description: >
   *       Returns all tokens owned by the requesting user.
   *       Super admins can see all tokens across users.
   *       **Raw tokens are never returned** — only masked display strings.
   *     tags: [API Tokens]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: token_type
   *         schema: { type: string, enum: [api_key, personal_access, others] }
   *       - in: query
   *         name: is_active
   *         schema: { type: boolean }
   *         description: "true = not revoked & not expired; false = revoked or expired"
   *       - in: query
   *         name: page
   *         schema: { type: integer, default: 1 }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, default: 20 }
   *     responses:
   *       200:
   *         description: Paginated list of tokens
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 tokens:
   *                   type: array
   *                   items:
   *                     type: object
   *                     properties:
   *                       uuid: { type: string }
   *                       token_id: { type: string }
   *                       masked_token: { type: string, example: "tok_TOK-00001234_••••••••••" }
   *                       name: { type: string }
   *                       token_type: { type: string }
   *                       scopes: { type: array }
   *                       is_active: { type: boolean }
   *                       last_used_at: { type: string }
   *                       expires_at: { type: string }
   *                 pagination:
   *                   type: object
   */
  static async list(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await TokenService.listTokens(actor.userUuid, actor, req.query);
      return res.json(ApiResponse.success(result, 'Tokens retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // GET /cs/api/v1/tokens/:uuid
  // ─────────────────────────────────────────────────────────────────────

  /**
   * @swagger
   * /cs/api/v1/tokens/{uuid}:
   *   get:
   *     summary: Get a single token by UUID
   *     description: Returns token metadata. The raw token and hash are never returned.
   *     tags: [API Tokens]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: uuid
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200:
   *         description: Token details (no raw token or hash)
   *       403:
   *         description: Token belongs to a different user
   *       404:
   *         description: Token not found
   */
  static async getOne(req, res, next) {
    try {
      TokenValidator.validateUuid(req.params.uuid, 'token uuid');
      const actor = buildActorContext(req);
      const token = await TokenService.getTokenByUuid(req.params.uuid, actor.userUuid, actor);
      return res.json(ApiResponse.success(token, 'Token retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // PATCH /cs/api/v1/tokens/:uuid
  // ─────────────────────────────────────────────────────────────────────

  /**
   * @swagger
   * /cs/api/v1/tokens/{uuid}:
   *   patch:
   *     summary: Update token metadata
   *     description: Update name, description, scopes, or expiry. Cannot update a revoked token.
   *     tags: [API Tokens]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: uuid
   *         required: true
   *         schema: { type: string, format: uuid }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               name:
   *                 type: string
   *                 maxLength: 100
   *               description:
   *                 type: string
   *                 maxLength: 255
   *               scopes:
   *                 type: array
   *                 items: { type: string }
   *               expires_at:
   *                 type: string
   *                 format: date-time
   *     responses:
   *       200:
   *         description: Token updated
   *       400:
   *         description: Token is revoked or validation error
   *       404:
   *         description: Token not found
   */
  static async update(req, res, next) {
    try {
      TokenValidator.validateUuid(req.params.uuid, 'token uuid');
      TokenValidator.validateUpdate(req.body);
      const actor = buildActorContext(req);
      const token = await TokenService.updateToken(actor, req.params.uuid, req.body);
      return res.json(ApiResponse.success(token, 'Token updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // POST /cs/api/v1/tokens/:uuid/revoke
  // ─────────────────────────────────────────────────────────────────────

  /**
   * @swagger
   * /cs/api/v1/tokens/{uuid}/revoke:
   *   post:
   *     summary: Revoke a token immediately
   *     description: >
   *       Sets revoked_at to the current time.
   *       The token becomes invalid instantly for all subsequent validation attempts.
   *     tags: [API Tokens]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: uuid
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200:
   *         description: Token revoked
   *       409:
   *         description: Token already revoked
   *       404:
   *         description: Token not found
   */
  static async revoke(req, res, next) {
    try {
      TokenValidator.validateUuid(req.params.uuid, 'token uuid');
      const actor = buildActorContext(req);
      const result = await TokenService.revokeToken(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Token revoked successfully'));
    } catch (err) {
      next(err);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // DELETE /cs/api/v1/tokens/:uuid
  // ─────────────────────────────────────────────────────────────────────

  /**
   * @swagger
   * /cs/api/v1/tokens/{uuid}:
   *   delete:
   *     summary: Soft-delete a token
   *     description: Paranoid soft delete. Token is permanently inaccessible after deletion.
   *     tags: [API Tokens]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: uuid
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200:
   *         description: Token deleted
   *       404:
   *         description: Token not found
   */
  static async remove(req, res, next) {
    try {
      TokenValidator.validateUuid(req.params.uuid, 'token uuid');
      const actor = buildActorContext(req);
      const result = await TokenService.deleteToken(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Token deleted successfully'));
    } catch (err) {
      next(err);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // POST /cs/api/v1/tokens/validate  ← INTERNAL SERVICE ENDPOINT
  // ─────────────────────────────────────────────────────────────────────

  /**
   * @swagger
   * /cs/api/v1/tokens/validate:
   *   post:
   *     summary: Validate a raw token (INTERNAL USE ONLY)
   *     description: >
   *       Used by the API Gateway or internal services to validate API Keys/PATs.
   *       Requires system or super_admin role. Performs indexed lookup by token_id,
   *       bcrypt verification, and checks revocation + expiry.
   *       **Never expose this endpoint publicly.**
   *     tags: [API Tokens]
   *     security:
   *       - bearerAuth: []
   *       - gatewaySecret: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [token]
   *             properties:
   *               token:
   *                 type: string
   *                 example: "tok_TOK-00001234_a8f9c2e1b7..."
   *                 description: "Full raw token string"
   *     responses:
   *       200:
   *         description: Validation result
   *         content:
   *           application/json:
   *             examples:
   *               valid:
   *                 value:
   *                   valid: true
   *                   user_id: "uuid-of-owner"
   *                   token_type: "api_key"
   *                   scopes: ["read:invoices"]
   *               invalid:
   *                 value:
   *                   valid: false
   *                   reason: "expired"
   *       400:
   *         description: Missing or malformed token
   *       403:
   *         description: Insufficient role (requires system or super_admin)
   */
  static async validate(req, res, next) {
    try {
      const { token } = req.body;
      TokenValidator.validateRawTokenFormat(token);
      const result = await TokenService.validateToken(token);
      return res.json(ApiResponse.success(result, 'Token validation complete'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = TokenController;
