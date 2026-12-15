'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Token Validator
// Plain-JS validator class — matches existing BusinessValidator / CardValidator
// patterns. No Joi/Zod; all validation is explicit for easy auditability.
// ─────────────────────────────────────────────────────────────────────────────

const ApiError = require('../../../utils/ApiError');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Only the long-lived token types managed by this module.
// 'access' and 'refresh' are auth-system territory — blocked here.
const ALLOWED_TOKEN_TYPES = ['api_key', 'personal_access', 'others'];

class TokenValidator {
  /**
   * Validate create token request.
   */
  static validateCreate(data = {}) {
    if (!data.name || String(data.name).trim() === '') {
      throw ApiError.badRequest("'name' is required", 'VALIDATION_ERROR');
    }

    if (data.name.length > 100) {
      throw ApiError.badRequest("'name' must be 100 characters or fewer", 'VALIDATION_ERROR');
    }

    if (!data.token_type) {
      throw ApiError.badRequest("'token_type' is required", 'VALIDATION_ERROR');
    }

    if (!ALLOWED_TOKEN_TYPES.includes(data.token_type)) {
      throw ApiError.badRequest(
        `'token_type' must be one of: ${ALLOWED_TOKEN_TYPES.join(', ')}`,
        'VALIDATION_ERROR',
      );
    }

    if (data.scopes !== undefined && data.scopes !== null) {
      if (!Array.isArray(data.scopes)) {
        throw ApiError.badRequest("'scopes' must be an array of strings", 'VALIDATION_ERROR');
      }
      for (const scope of data.scopes) {
        if (typeof scope !== 'string' || scope.trim() === '') {
          throw ApiError.badRequest(
            "'scopes' array must contain non-empty strings only",
            'VALIDATION_ERROR',
          );
        }
      }
    }

    if (data.expires_at !== undefined && data.expires_at !== null) {
      const expiresAt = new Date(data.expires_at);
      if (isNaN(expiresAt.getTime())) {
        throw ApiError.badRequest("'expires_at' must be a valid ISO date-time", 'VALIDATION_ERROR');
      }
      if (expiresAt <= new Date()) {
        throw ApiError.badRequest("'expires_at' must be a future date", 'VALIDATION_ERROR');
      }
    }

    if (data.description && data.description.length > 255) {
      throw ApiError.badRequest(
        "'description' must be 255 characters or fewer",
        'VALIDATION_ERROR',
      );
    }
  }

  /**
   * Validate update token request.
   */
  static validateUpdate(data = {}) {
    const allowedKeys = ['name', 'description', 'scopes', 'expires_at'];
    const provided = Object.keys(data).filter((k) => allowedKeys.includes(k));

    if (provided.length === 0) {
      throw ApiError.badRequest(
        `At least one of [${allowedKeys.join(', ')}] is required for update`,
        'VALIDATION_ERROR',
      );
    }

    if (data.name !== undefined) {
      if (!data.name || String(data.name).trim() === '') {
        throw ApiError.badRequest("'name' cannot be empty", 'VALIDATION_ERROR');
      }
      if (data.name.length > 100) {
        throw ApiError.badRequest("'name' must be 100 characters or fewer", 'VALIDATION_ERROR');
      }
    }

    if (data.description !== undefined && data.description !== null) {
      if (data.description.length > 255) {
        throw ApiError.badRequest(
          "'description' must be 255 characters or fewer",
          'VALIDATION_ERROR',
        );
      }
    }

    if (data.scopes !== undefined && data.scopes !== null) {
      if (!Array.isArray(data.scopes)) {
        throw ApiError.badRequest("'scopes' must be an array of strings", 'VALIDATION_ERROR');
      }
      for (const scope of data.scopes) {
        if (typeof scope !== 'string' || scope.trim() === '') {
          throw ApiError.badRequest(
            "'scopes' array must contain non-empty strings only",
            'VALIDATION_ERROR',
          );
        }
      }
    }

    if (data.expires_at !== undefined && data.expires_at !== null) {
      const expiresAt = new Date(data.expires_at);
      if (isNaN(expiresAt.getTime())) {
        throw ApiError.badRequest("'expires_at' must be a valid ISO date-time", 'VALIDATION_ERROR');
      }
      if (expiresAt <= new Date()) {
        throw ApiError.badRequest("'expires_at' must be a future date", 'VALIDATION_ERROR');
      }
    }
  }

  /**
   * Validate raw token string format: tok_<token_id>_<random>
   */
  static validateRawTokenFormat(rawToken) {
    if (!rawToken || typeof rawToken !== 'string') {
      throw ApiError.badRequest("'token' is required", 'VALIDATION_ERROR');
    }
    if (!rawToken.startsWith('tok_')) {
      throw ApiError.badRequest(
        'Invalid token format. Expected: tok_<token_id>_<random>',
        'INVALID_TOKEN_FORMAT',
      );
    }
  }

  /**
   * Standard UUID validator.
   */
  static validateUuid(uuid, label = 'uuid') {
    if (!uuid || !UUID_RE.test(uuid)) {
      throw ApiError.badRequest(`'${label}' must be a valid UUID`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = TokenValidator;
