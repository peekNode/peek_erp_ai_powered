const { Op, where, fn, col } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const { User, UserSecurity } = require('../../../models');
const PasswordService = require('./password.service');
const TokenService = require('./token.service');
const AuditService = require('./audit.service');
const { sendMail } = require('../../../services/mailer.service');
const logger = require('../../../globals/logger');

const RESET_MINUTES = 60;

/**
 * Handles change password, forgot password, and reset password flows.
 */
class PasswordManagementService {
  /** People do not always type their address in the same upper and lower case. */
  static _findActiveUser(email) {
    return User.findOne({
      where: {
        is_deleted: false,
        status: 'active',
        [Op.and]: where(fn('lower', col('email')), email.trim().toLowerCase()),
      },
    });
  }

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
   * Forgot password: sends a link by email. The answer is the same for every address, so nobody
   * can find out who has an account, and it never contains the link itself.
   */
  static async requestPasswordReset(email) {
    const user = await PasswordManagementService._findActiveUser(email);
    if (user) {
      // Not awaited: waiting would show by the time taken that the account exists
      PasswordManagementService._sendResetLink(user).catch((err) =>
        logger.error(`Password reset email could not be sent: ${err.message}`),
      );
    }
    return { message: 'If this email has an account, a link is on its way.' };
  }

  static async _sendResetLink(user) {
    const token = TokenService.generateSecureToken();
    await TokenService.storeOtpToken(user.uuid, token, RESET_MINUTES);
    await AuditService.log('PASSWORD_RESET_REQUESTED', { user: user.uuid });

    // After the # so that the token is not sent to servers and does not appear in their logs.
    // The address comes from the configuration, never from the request, which can be forged.
    const base = (process.env.FRONTEND_ORIGIN || 'http://localhost:3000').replace(/\/$/, '');
    const link = `${base}/reset-password#${new URLSearchParams({ token, email: user.email })}`;
    const notYou = 'If you did not ask for this, ignore this email. Your password stays the same.';
    await sendMail({
      to: user.email,
      subject: 'Choose a new PeekERP password',
      text: `Hello,\n\nopen this link to choose a new password. It works once, for ${RESET_MINUTES} minutes:\n\n${link}\n\n${notYou}\n`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#17203a;max-width:480px">
<p>Hello,</p><p>choose a new password with this button. It works once, for ${RESET_MINUTES} minutes.</p>
<p><a href="${link.replace(/&/g, '&amp;')}" style="display:inline-block;background:#2b63f3;color:#fff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px">Choose a new password</a></p>
<p style="color:#5a6275">${notYou}</p></div>`,
    });
  }

  /**
   * Reset password using a valid OTP token.
   */
  static async resetPassword(email, token, newPassword) {
    const invalid = () =>
      ApiError.badRequest(
        'This link is no longer valid. Please ask for a new one.',
        'INVALID_RESET_TOKEN',
      );
    const user = await PasswordManagementService._findActiveUser(email);
    if (!user) throw invalid();

    // Consume the OTP token (validates & revokes it)
    try {
      await TokenService.consumeOtpToken(token, user.uuid);
    } catch {
      throw invalid();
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

    return { message: 'Your password has been changed. Please log in.' };
  }
}

module.exports = PasswordManagementService;
