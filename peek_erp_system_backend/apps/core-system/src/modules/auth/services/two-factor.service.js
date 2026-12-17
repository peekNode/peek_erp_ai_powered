const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const ApiError = require('../../../utils/ApiError');
const { UserSecurity, User } = require('../../../models');
const TokenService = require('./token.service');
const AuditService = require('./audit.service');
const SubscriptionAccess = require('../../subscription/services/subscriptionAccess.service');

const APP_NAME = 'PeekERP';

class TwoFactorService {
  /**
   * Step 1: Enable 2FA — generate a secret and QR code.
   * The user must verify with a TOTP code to activate (not enabled yet).
   */
  static async enable(userUuid) {
    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (!security) throw ApiError.notFound('Security profile not found');

    if (security.two_factor_enabled) {
      throw ApiError.conflict('2FA is already enabled', 'TWO_FACTOR_ALREADY_ENABLED');
    }

    const user = await User.findByPk(userUuid);

    const secret = speakeasy.generateSecret({
      length: 20,
      name: `${APP_NAME}:${user.email}`,
    });

    // Store the secret temporarily (not active until verified)
    await security.update({ two_factor_secret: secret.base32 });

    const qrCode = await QRCode.toDataURL(secret.otpauth_url);

    await AuditService.log('TWO_FACTOR_SETUP_STARTED', { user: userUuid });

    return {
      secret: secret.base32,
      qr_code: qrCode,
      otpauth_url: secret.otpauth_url,
      message:
        'Scan the QR code with your authenticator app, then call /auth/2fa/verify to activate.',
    };
  }

  /**
   * Step 2: Verify the TOTP code and activate 2FA.
   * Also generates recovery codes.
   */
  static async verifyAndActivate(userUuid, code) {
    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (!security) throw ApiError.notFound('Security profile not found');

    if (security.two_factor_enabled) {
      throw ApiError.conflict('2FA is already active', 'TWO_FACTOR_ALREADY_ACTIVE');
    }

    if (!security.two_factor_secret) {
      throw ApiError.badRequest(
        '2FA setup not started. Call /auth/2fa/enable first.',
        'TWO_FACTOR_NOT_INITIATED',
      );
    }

    const isValid = speakeasy.totp.verify({
      secret: security.two_factor_secret,
      encoding: 'base32',
      token: code,
      window: 1, // allow 30s drift
    });

    if (!isValid) throw ApiError.badRequest('Invalid 2FA code', 'INVALID_2FA_CODE');

    // Generate 8 recovery codes
    const recoveryCodes = TwoFactorService._generateRecoveryCodes(8);

    await security.update({
      two_factor_enabled: true,
      two_factor_recovery_codes: recoveryCodes,
    });

    await AuditService.log('TWO_FACTOR_ACTIVATED', { user: userUuid });

    return {
      message: '2FA activated successfully',
      recovery_codes: recoveryCodes,
      warning: 'Save these recovery codes. They will not be shown again.',
    };
  }

  /**
   * Step 3: Verify TOTP code during login (after password check).
   * Called with temp_token from the 2FA login challenge.
   */
  static async verifyLoginCode(userUuid, code) {
    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (!security || !security.two_factor_enabled) {
      throw ApiError.badRequest('2FA is not enabled for this user');
    }

    // Try TOTP first
    const isValidTotp = speakeasy.totp.verify({
      secret: security.two_factor_secret,
      encoding: 'base32',
      token: code,
      window: 1,
    });

    if (isValidTotp) {
      await AuditService.log('TWO_FACTOR_VERIFIED', { user: userUuid });
      return true;
    }

    // Try recovery codes
    const recoveryCodes = security.two_factor_recovery_codes || [];
    const codeIndex = recoveryCodes.indexOf(code);
    if (codeIndex !== -1) {
      // Burn the recovery code
      recoveryCodes.splice(codeIndex, 1);
      await security.update({ two_factor_recovery_codes: recoveryCodes });
      await AuditService.log('TWO_FACTOR_RECOVERY_CODE_USED', { user: userUuid });
      return true;
    }

    await AuditService.log('TWO_FACTOR_FAILED', { user: userUuid });
    throw ApiError.badRequest('Invalid 2FA code', 'INVALID_2FA_CODE');
  }

  /**
   * Disable 2FA — requires current TOTP code for confirmation.
   */
  static async disable(userUuid, code) {
    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (!security) throw ApiError.notFound('Security profile not found');

    if (!security.two_factor_enabled) {
      throw ApiError.badRequest('2FA is not enabled', 'TWO_FACTOR_NOT_ENABLED');
    }

    await TwoFactorService.verifyLoginCode(userUuid, code);

    await security.update({
      two_factor_enabled: false,
      two_factor_secret: null,
      two_factor_recovery_codes: null,
    });

    await AuditService.log('TWO_FACTOR_DISABLED', { user: userUuid });
    return { message: '2FA disabled successfully' };
  }

  /**
   * Complete login after 2FA verification — return full tokens.
   */
  static async completeTwoFactorLogin(userUuid, code, options = {}) {
    await TwoFactorService.verifyLoginCode(userUuid, code);

    const { User: UserModel } = require('../../../models');
    const user = await UserModel.findByPk(userUuid);
    if (!user || user.status !== 'active') throw ApiError.unauthorized('User not available');
    await SubscriptionAccess.assertMaySignIn(user);

    const accessToken = TokenService.generateAccessToken(user);
    const refreshToken = TokenService.generateRefreshToken(user, { remember: options.remember });

    await TokenService.storeRefreshToken(user.uuid, refreshToken, {
      ip: options.ip,
      userAgent: options.userAgent,
    });

    const { UserSecurity: UserSec } = require('../../../models');
    const sec = await UserSec.findOne({ where: { user_uuid: userUuid } });
    if (sec) await sec.update({ last_login_at: new Date() });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: 900,
    };
  }

  static _generateRecoveryCodes(count = 8) {
    const codes = [];
    for (let i = 0; i < count; i++) {
      const code = `${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      codes.push(code);
    }
    return codes;
  }
}

module.exports = TwoFactorService;
