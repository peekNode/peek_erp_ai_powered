const ApiError = require('../../../utils/ApiError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

class UserValidator {
  static validateCreate(dto) {
    const { email, password, username } = dto;
    if (!email || !EMAIL_REGEX.test(email)) {
      throw ApiError.badRequest('A valid email address is required', 'VALIDATION_ERROR');
    }
    if (!password || !PASSWORD_REGEX.test(password)) {
      throw ApiError.badRequest(
        'Password must be at least 8 characters with uppercase, lowercase, number and special character',
        'WEAK_PASSWORD',
      );
    }
    if (!username || username.length < 3 || username.length > 32) {
      throw ApiError.badRequest('username must be 3-32 characters', 'VALIDATION_ERROR');
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
      throw ApiError.badRequest(
        'username can only contain letters, numbers, underscores, hyphens, and dots',
        'VALIDATION_ERROR',
      );
    }
  }

  static validateUpdate(dto) {
    if (dto.email !== undefined && !EMAIL_REGEX.test(dto.email)) {
      throw ApiError.badRequest('A valid email address is required', 'VALIDATION_ERROR');
    }
    if (
      dto.username !== undefined &&
      (dto.username.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(dto.username))
    ) {
      throw ApiError.badRequest(
        'username must be 3+ chars and alphanumeric only',
        'VALIDATION_ERROR',
      );
    }
    if (dto.status !== undefined && !['active', 'inactive', 'locked'].includes(dto.status)) {
      throw ApiError.badRequest('status must be active, inactive, or locked', 'VALIDATION_ERROR');
    }
    if (dto.phone !== undefined && dto.phone !== null && String(dto.phone).length > 30) {
      throw ApiError.badRequest('phone must be at most 30 characters', 'VALIDATION_ERROR');
    }
  }

  static validateUpdateMe(dto) {
    if (
      dto.username !== undefined &&
      (dto.username.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(dto.username))
    ) {
      throw ApiError.badRequest(
        'username must be 3+ chars and alphanumeric only',
        'VALIDATION_ERROR',
      );
    }
    if (dto.phone !== undefined && dto.phone !== null && String(dto.phone).length > 30) {
      throw ApiError.badRequest('phone must be at most 30 characters', 'VALIDATION_ERROR');
    }
  }

  static validateUuid(value, field = 'uuid') {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!value || !UUID_REGEX.test(value)) {
      throw ApiError.badRequest(`${field} must be a valid UUID`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = UserValidator;
