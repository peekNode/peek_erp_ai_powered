const { PASSWORD_MIN_LENGTH } = require('../constants/auth.constants');
const ApiError = require('../../../utils/ApiError');

class PasswordPolicy {
  static validate(password) {
    // ensure string
    if (typeof password !== 'string') {
      throw ApiError.badRequest(
        `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
        'WEAK_PASSWORD',
      );
    }

    if (password.length < PASSWORD_MIN_LENGTH) {
      throw ApiError.badRequest(
        `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
        'WEAK_PASSWORD',
      );
    }

    if (!/[A-Z]/.test(password)) {
      throw ApiError.badRequest('Password must contain uppercase letter', 'WEAK_PASSWORD');
    }

    if (!/[0-9]/.test(password)) {
      throw ApiError.badRequest('Password must contain number', 'WEAK_PASSWORD');
    }

    if (!/[!@#$%^&*]/.test(password)) {
      throw ApiError.badRequest('Password must contain special character', 'WEAK_PASSWORD');
    }

    return true;
  }
}

module.exports = PasswordPolicy;
