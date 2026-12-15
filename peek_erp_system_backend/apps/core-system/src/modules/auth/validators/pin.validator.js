const ApiError = require('../../../utils/ApiError');

class PinValidator {
  static validateSet(dto) {
    PinValidator._requirePin(dto.pin, 'pin');
  }

  static validateChange(dto) {
    PinValidator._requirePin(dto.current_pin, 'current_pin');
    PinValidator._requirePin(dto.new_pin, 'new_pin');
  }

  static validateVerify(dto) {
    PinValidator._requirePin(dto.pin, 'pin');
  }

  static _requirePin(value, field) {
    if (!value || !/^\d{4,8}$/.test(String(value))) {
      throw ApiError.badRequest(`${field} must be 4-8 numeric digits`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = PinValidator;
