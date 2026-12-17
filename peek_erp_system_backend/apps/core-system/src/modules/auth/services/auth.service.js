const ApiError = require('../../../utils/ApiError');
const { User, UserSecurity } = require('../../../models');

const PasswordService = require('./password.service');
const LockoutService = require('./lockout.service');
const TokenService = require('./token.service');
const AuditService = require('./audit.service');
const SubscriptionAccess = require('../../subscription/services/subscriptionAccess.service');

class AuthService {
  /**
   * Login with email + password.
   * If 2FA is enabled, returns { requires_2fa: true, temp_token } instead of full tokens.
   */
  static async login(email, password, options = {}) {
    const user = await User.findOne({
      where: { email, is_deleted: false },
      include: [
        {
          model: require('../../../models').UserRole,
          as: 'userRoles',
          include: [{ model: require('../../../models').Role, as: 'role' }],
        },
      ],
    });
    if (!user) throw ApiError.unauthorized('Invalid credentials');

    if (user.status !== 'active') throw ApiError.forbidden('Account inactive or locked');

    const security = await UserSecurity.findOne({ where: { user_uuid: user.uuid } });
    if (!security) throw ApiError.internal('Security profile missing');

    if (security.lockout_until && security.lockout_until > new Date()) {
      throw ApiError.forbidden('Account temporarily locked due to too many failed attempts');
    }

    const isValid = await PasswordService.verify(password, security.password_hash);
    if (!isValid) {
      await LockoutService.recordFailedAttempt(security);
      await AuditService.log('LOGIN_FAILED', { user: user.uuid });
      throw ApiError.unauthorized('Invalid credentials');
    }

    await LockoutService.resetAttempts(security);

    // After the password, so that strangers do not learn anything about the business
    await SubscriptionAccess.assertMaySignIn(user);

    // ── 2FA Check ─────────────────────────────────────────────────────────
    if (security.two_factor_enabled) {
      // Issue a short-lived temp token to complete 2FA step
      const tempToken = TokenService.generateAccessToken({
        uuid: user.uuid,
        account_type: '2fa_pending',
      });
      await AuditService.log('LOGIN_2FA_REQUIRED', { user: user.uuid });
      return { requires_2fa: true, temp_token: tempToken };
    }

    // ── Full login ─────────────────────────────────────────────────────────
    const accessToken = TokenService.generateAccessToken(user);
    const refreshToken = TokenService.generateRefreshToken(user, { remember: options.remember });

    // Store refresh token in DB for revocation tracking
    await TokenService.storeRefreshToken(user.uuid, refreshToken, {
      ip: options.ip,
      userAgent: options.userAgent,
    });

    // Update last_login_at
    await security.update({ last_login_at: new Date() });
    await AuditService.log('LOGIN_SUCCESS', { user: user.uuid });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: 900,
    };
  }

  /**
   * Refresh access token using a valid, non-revoked refresh token.
   */
  static async refresh(rawRefreshToken, options = {}) {
    let payload, dbRecord;
    try {
      ({ payload, dbRecord } = await TokenService.validateAndLoadRefreshToken(rawRefreshToken));
    } catch {
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }

    const user = await User.findByPk(payload.sub, {
      include: [
        {
          model: require('../../../models').UserRole,
          as: 'userRoles',
          include: [{ model: require('../../../models').Role, as: 'role' }],
        },
      ],
    });
    if (!user || user.status !== 'active' || user.is_deleted) {
      throw ApiError.unauthorized('Invalid refresh token');
    }

    await SubscriptionAccess.assertMaySignIn(user);

    // Rotate: revoke old, issue new
    if (!(await TokenService.revokeToken(dbRecord))) {
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }

    const newAccessToken = TokenService.generateAccessToken(user);
    const newRefreshToken = TokenService.generateRefreshToken(
      user,
      payload.remember ? { remember: true, exp: payload.exp } : {},
    );

    await TokenService.storeRefreshToken(user.uuid, newRefreshToken, {
      ip: options.ip,
      userAgent: options.userAgent,
    });

    return {
      access_token: newAccessToken,
      refresh_token: newRefreshToken,
      token_type: 'Bearer',
      expires_in: 900,
    };
  }

  /**
   * Logout — revoke the provided refresh token and update last_logout_at.
   */
  static async logout(userUuid, rawRefreshToken) {
    // Try to revoke the specific refresh token
    try {
      const { dbRecord } = await TokenService.validateAndLoadRefreshToken(rawRefreshToken);
      await TokenService.revokeToken(dbRecord);
    } catch {
      // Token may already be expired/invalid — still proceed with logout
    }

    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (security) await security.update({ last_logout_at: new Date() });

    await AuditService.log('LOGOUT', { user: userUuid });
    return { message: 'Logged out successfully' };
  }

  /**
   * Logout all devices — revoke ALL refresh tokens for this user.
   */
  static async logoutAll(userUuid) {
    await TokenService.revokeAllUserRefreshTokens(userUuid);

    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (security) await security.update({ last_logout_at: new Date() });

    await AuditService.log('LOGOUT_ALL', { user: userUuid });
    return { message: 'Logged out from all devices' };
  }
}

module.exports = AuthService;
