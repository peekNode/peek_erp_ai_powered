// src/modules/auth/services/token.service.js
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { Op } = require('sequelize');
const { Token } = require('../../../models');
const TokenPolicy = require('../policies/token.policy');
const env = require('../../../config/env');

class TokenService {
  // ─── JWT generation ────────────────────────────────────────────────────────

  static generateAccessToken(user) {
    if (!env.JWT_SECRET) throw new Error('JWT_SECRET is not defined');

    // Extract and normalize roles from user object (if available)
    const roles = user.userRoles
      ? user.userRoles
          .map((ur) => {
            const roleName = ur.role?.name || '';
            return roleName.toUpperCase().replace(/\s+/g, '_');
          })
          .filter(Boolean)
      : [];

    return jwt.sign(
      {
        sub: user.uuid,
        type: user.account_type,
        roles: roles,
      },
      env.JWT_SECRET,
      {
        expiresIn: TokenPolicy.accessExpiry(),
      },
    );
  }

  /**
   * @param {object} user
   * @param {object} [options]
   * @param {boolean} [options.remember] "Remember me": the login lasts 30 days
   * @param {number} [options.exp] Keep this end (seconds). A remembered login is renewed often,
   *   but still ends 30 days after the password was entered.
   */
  static generateRefreshToken(user, { remember = false, exp } = {}) {
    if (!env.JWT_REFRESH_SECRET) throw new Error('JWT_REFRESH_SECRET is not defined');
    return jwt.sign(
      {
        sub: user.uuid,
        type: 'refresh',
        ...(remember && { remember: true }),
        ...(exp && { exp }),
      },
      env.JWT_REFRESH_SECRET,
      {
        // Also the id of the stored record, see validateAndLoadRefreshToken
        jwtid: crypto.randomUUID(),
        ...(!exp && { expiresIn: TokenPolicy.refreshExpiry(remember) }),
      },
    );
  }

  static verifyRefreshToken(token) {
    return jwt.verify(token, env.JWT_REFRESH_SECRET);
  }

  // ─── DB-backed token storage for revocation ───────────────────────────────

  /**
   * Store a refresh token hash in the tokens table for revocation tracking.
   * @param {string} userUuid
   * @param {string} rawToken - the raw JWT
   * @param {object} options - { ip, userAgent }
   * @returns {Promise<Token>}
   */
  static async storeRefreshToken(userUuid, rawToken, options = {}) {
    // Calculate expiry from JWT payload
    const decoded = jwt.decode(rawToken);
    const expiresAt = decoded?.exp ? new Date(decoded.exp * 1000) : null;

    return Token.create({
      uuid: decoded?.jti,
      token: rawToken, // beforeSave hook hashes this
      token_type: 'refresh',
      user_id: userUuid,
      name: 'refresh_token',
      ip_address: options.ip || null,
      user_agent: options.userAgent || null,
      expires_at: expiresAt,
      created_by: userUuid,
    });
  }

  /**
   * Store a password-reset / OTP token (plain, no JWT).
   * @param {string} userUuid
   * @param {string} rawToken
   * @param {number} ttlMinutes
   * @returns {{ token: Token, rawToken: string }}
   */
  static async storeOtpToken(userUuid, rawToken, ttlMinutes = 60) {
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
    const record = await Token.create({
      token: rawToken,
      token_type: 'others',
      user_id: userUuid,
      name: 'password_reset',
      expires_at: expiresAt,
      created_by: userUuid,
    });
    return { record, rawToken };
  }

  /**
   * Generate a secure random reset token (hex).
   * @returns {string}
   */
  static generateSecureToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Validate a refresh JWT against the DB — ensure it hasn't been revoked.
   * @param {string} rawToken
   * @returns {Promise<{payload: object, dbRecord: Token}>}
   */
  static async validateAndLoadRefreshToken(rawToken) {
    // Verify JWT signature first
    const payload = TokenService.verifyRefreshToken(rawToken);

    // By its id. Comparing hashes does not work here: bcrypt reads only 72 characters, and these
    // are the same in all logins of a user, so a login that was ended would still be accepted.
    const dbRecord =
      payload.jti &&
      (await Token.findOne({
        where: {
          uuid: payload.jti,
          user_id: payload.sub,
          token_type: 'refresh',
          revoked_at: null,
          expires_at: { [Op.gt]: new Date() },
        },
      }));

    if (!dbRecord) throw new Error('Refresh token revoked or not found');

    return { payload, dbRecord };
  }

  /**
   * Revoke a single token record.
   * @param {Token} tokenRecord
   * @returns {Promise<boolean>} false if it was already revoked, also at the same moment
   */
  static async revokeToken(tokenRecord) {
    const [revoked] = await Token.update(
      { revoked_at: new Date() },
      { where: { uuid: tokenRecord.uuid, revoked_at: null } },
    );
    return revoked > 0;
  }

  /**
   * Revoke all refresh tokens for a user (logout all devices).
   * @param {string} userUuid
   */
  static async revokeAllUserRefreshTokens(userUuid) {
    await Token.update(
      { revoked_at: new Date() },
      {
        where: {
          user_id: userUuid,
          token_type: 'refresh',
          revoked_at: null,
          deleted_at: null,
        },
      },
    );
  }

  /**
   * Find and validate a password-reset OTP token.
   * @param {string} rawToken
   * @param {string} userUuid
   * @returns {Promise<Token>}
   */
  static async consumeOtpToken(rawToken, userUuid) {
    const records = await Token.findAll({
      where: {
        user_id: userUuid,
        token_type: 'others',
        name: 'password_reset',
        revoked_at: null,
        expires_at: { [Op.gt]: new Date() },
        deleted_at: null,
      },
      order: [['created_at', 'DESC']],
      limit: 5,
    });

    let found = null;
    for (const record of records) {
      const match = await Token.verifyToken(rawToken, record.token);
      if (match) {
        found = record;
        break;
      }
    }

    if (!found) throw new Error('Invalid or expired reset token');

    // Works once, also for two requests at the same moment
    const [used] = await Token.update(
      { revoked_at: new Date() },
      { where: { uuid: found.uuid, revoked_at: null } },
    );
    if (!used) throw new Error('Invalid or expired reset token');

    // Older links of this user are void too
    await Token.update(
      { revoked_at: new Date() },
      {
        where: {
          user_id: userUuid,
          token_type: 'others',
          name: 'password_reset',
          revoked_at: null,
        },
      },
    );
    return found;
  }
}

module.exports = TokenService;
