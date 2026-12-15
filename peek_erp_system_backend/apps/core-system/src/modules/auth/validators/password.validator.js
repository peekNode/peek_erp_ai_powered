const ApiError = require('../../../utils/ApiError');

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{8,}$/;

class PasswordValidator {
  static validateChangePassword(dto) {
    const { old_password, new_password } = dto;
    if (!old_password) throw ApiError.badRequest('old_password is required', 'VALIDATION_ERROR');
    if (!new_password) throw ApiError.badRequest('new_password is required', 'VALIDATION_ERROR');
    PasswordValidator._checkStrength(new_password, 'new_password');
  }

  static validateForgotPassword(dto) {
    const { email } = dto;
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw ApiError.badRequest('A valid email address is required', 'VALIDATION_ERROR');
    }
  }

  static validateResetPassword(dto) {
    const { email, token, new_password } = dto;
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw ApiError.badRequest('A valid email address is required', 'VALIDATION_ERROR');
    }
    if (typeof token !== 'string' || token.length < 10)
      throw ApiError.badRequest('Valid reset token is required', 'VALIDATION_ERROR');
    if (!new_password) throw ApiError.badRequest('new_password is required', 'VALIDATION_ERROR');
    PasswordValidator._checkStrength(new_password, 'new_password');
  }

  static _checkStrength(password, field = 'password') {
    if (!PASSWORD_REGEX.test(password)) {
      throw ApiError.badRequest(
        `${field} needs at least 8 characters with an uppercase and a lowercase letter, a number and one of !@#$%^&*`,
        'WEAK_PASSWORD',
      );
    }
  }
}

module.exports = PasswordValidator;
