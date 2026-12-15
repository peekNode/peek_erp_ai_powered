const ApiError = require('../../../utils/ApiError');

class AuthValidator {
  static validateLogin(dto) {
    if (!dto.email || !dto.password) throw ApiError.badRequest('Email and password required');
  }

  static validateRefresh(dto) {
    if (!dto.refresh_token) throw ApiError.badRequest('Refresh token required');
  }
}

module.exports = AuthValidator;
