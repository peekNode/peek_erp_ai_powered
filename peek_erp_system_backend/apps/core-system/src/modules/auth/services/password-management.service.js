const ApiError = require('../../../utils/ApiError');
const { User, UserSecurity } = require('../../../models');
const PasswordService = require('./password.service');
const TokenService = require('./token.service');
const AuditService = require('./audit.service');

/**
 * Handles change password, forgot password, and reset password flows.
 */
class PasswordManagementService {
  /**
   * Change password (authenticated user).
   * Requires old password verification before setting new one.
   */
  static async changePassword(userUuid, oldPassword, newPassword) {
    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (!security) throw ApiError.notFound('Security profile not found');

    const isValid = await PasswordService.verify(oldPassword, security.password_hash);
    if (!isValid) throw ApiError.badRequest('Current password is incorrect', 'WRONG_PASSWORD');

    if (oldPassword === newPassword) {
      throw ApiError.badRequest(
        'New password must be different from the current password',
        'SAME_PASSWORD',
      );
    }

    const newHash = await PasswordService.hash(newPassword);
    await security.update({
      password_hash: newHash,
      password_changed_at: new Date(),
      last_password_changed_at: new Date(),
      password_change_required: false,
    });

    // Revoke all refresh tokens to force re-login on all devices
    await TokenService.revokeAllUserRefreshTokens(userUuid);
    await AuditService.log('PASSWORD_CHANGED', { user: userUuid });

    return { message: 'Password changed successfully. Please log in again.' };
  }

  /**
   * Initiate forgot password — generate reset token and return it.
   * In production: send token via email. Here we return enough info for the reset flow.
   */
  static async requestPasswordReset(email) {
    const user = await User.findOne({ where: { email, is_deleted: false } });

    // Always respond with the same message to prevent email enumeration
    if (!user) {
      return { message: 'If that email exists, a reset link has been sent.' };
    }

    if (user.status === 'locked') {
      throw ApiError.forbidden('Account is locked. Contact support.');
    }

    const rawToken = TokenService.generateSecureToken();
    await TokenService.storeOtpToken(user.uuid, rawToken, 60); // 60-min TTL

    await AuditService.log('PASSWORD_RESET_REQUESTED', { user: user.uuid });

    // In production: send rawToken via email.
    // For now, return it (dev/test only). Production should NOT return this.
    return {
      message: 'If that email exists, a reset link has been sent.',
      // Only returned in non-production for testing
      ...(process.env.NODE_ENV !== 'production' && {
        reset_token: rawToken,
        expires_in_minutes: 60,
      }),
    };
  }

  /**
   * Reset password using a valid OTP token.
   */
  static async resetPassword(email, token, newPassword) {
    const user = await User.findOne({ where: { email, is_deleted: false } });
    if (!user) throw ApiError.badRequest('Invalid reset request', 'INVALID_RESET');

    // Consume the OTP token (validates & revokes it)
    try {
      await TokenService.consumeOtpToken(token, user.uuid);
    } catch {
      throw ApiError.badRequest('Invalid or expired reset token', 'INVALID_RESET_TOKEN');
    }

    const security = await UserSecurity.findOne({ where: { user_uuid: user.uuid } });
    if (!security) throw ApiError.internal('Security profile missing');

    const newHash = await PasswordService.hash(newPassword);
    await security.update({
      password_hash: newHash,
      password_changed_at: new Date(),
      last_password_changed_at: new Date(),
      password_change_required: false,
      failed_login_count: 0,
      lockout_until: null,
    });

    // Revoke all sessions
    await TokenService.revokeAllUserRefreshTokens(user.uuid);
    await AuditService.log('PASSWORD_RESET_COMPLETE', { user: user.uuid });

    return { message: 'Password reset successfully. Please log in with your new password.' };
  }
}

module.exports = PasswordManagementService;
