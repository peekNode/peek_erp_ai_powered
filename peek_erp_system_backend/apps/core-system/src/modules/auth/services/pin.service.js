const ApiError = require('../../../utils/ApiError');
const { UserSecurity } = require('../../../models');
const PasswordService = require('./password.service');
const AuditService = require('./audit.service');

const PIN_LENGTH = 6;

class PinService {
  /**
   * Set a PIN for the first time.
   */
  static async setPin(userUuid, pin) {
    PinService._validatePin(pin);

    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (!security) throw ApiError.notFound('Security profile not found');

    if (security.pin_hash) {
      throw ApiError.conflict('PIN is already set. Use change-pin to update.', 'PIN_ALREADY_SET');
    }

    const pinHash = await PasswordService.hash(pin);
    await security.update({ pin_hash: pinHash });
    await AuditService.log('PIN_SET', { user: userUuid });

    return { message: 'PIN set successfully' };
  }

  /**
   * Change an existing PIN.
   */
  static async changePin(userUuid, currentPin, newPin) {
    PinService._validatePin(currentPin);
    PinService._validatePin(newPin);

    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (!security) throw ApiError.notFound('Security profile not found');

    if (!security.pin_hash) {
      throw ApiError.badRequest('No PIN is set. Use set-pin first.', 'PIN_NOT_SET');
    }

    const isValid = await PasswordService.verify(currentPin, security.pin_hash);
    if (!isValid) throw ApiError.badRequest('Current PIN is incorrect', 'WRONG_PIN');

    if (currentPin === newPin) {
      throw ApiError.badRequest('New PIN must differ from current PIN', 'SAME_PIN');
    }

    const newPinHash = await PasswordService.hash(newPin);
    await security.update({ pin_hash: newPinHash });
    await AuditService.log('PIN_CHANGED', { user: userUuid });

    return { message: 'PIN changed successfully' };
  }

  /**
   * Verify a PIN (for sensitive operations).
   */
  static async verifyPin(userUuid, pin) {
    PinService._validatePin(pin);

    const security = await UserSecurity.findOne({ where: { user_uuid: userUuid } });
    if (!security) throw ApiError.notFound('Security profile not found');

    if (!security.pin_hash) {
      throw ApiError.badRequest('No PIN is set for this account', 'PIN_NOT_SET');
    }

    const isValid = await PasswordService.verify(pin, security.pin_hash);
    if (!isValid) {
      await AuditService.log('PIN_VERIFY_FAILED', { user: userUuid });
      throw ApiError.badRequest('Incorrect PIN', 'WRONG_PIN');
    }

    await AuditService.log('PIN_VERIFIED', { user: userUuid });
    return { verified: true };
  }

  static _validatePin(pin) {
    if (!pin || typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) {
      throw ApiError.badRequest(
        `PIN must be ${PIN_LENGTH} digits (4-8 numeric digits)`,
        'INVALID_PIN_FORMAT',
      );
    }
  }
}

module.exports = PinService;
