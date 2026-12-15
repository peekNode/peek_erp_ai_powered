const ApiError = require('../../../utils/ApiError');

class TwoFactorValidator {
  static validateVerify(dto) {
    TwoFactorValidator._requireCode(dto.code);
  }

  static validateDisable(dto) {
    TwoFactorValidator._requireCode(dto.code);
  }

  static validateCompleteLogin(dto) {
    if (!dto.temp_token) throw ApiError.badRequest('temp_token is required', 'VALIDATION_ERROR');
    TwoFactorValidator._requireCode(dto.code);
  }

  static _requireCode(code) {
    if (
      !code ||
      !/^[0-9A-Z]{4,8}(-[0-9A-Z]{4,8})?$/.test(String(code).toUpperCase().replace(/\s/g, ''))
    ) {
      throw ApiError.badRequest(
        'A valid TOTP code or recovery code is required',
        'VALIDATION_ERROR',
      );
    }
  }
}

module.exports = TwoFactorValidator;
