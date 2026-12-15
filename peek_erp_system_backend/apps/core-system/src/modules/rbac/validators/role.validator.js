const ApiError = require('../../../utils/ApiError');

const VALID_ROLE_TYPES = ['super_admin', 'admin', 'owner', 'branch_manager', 'custom'];

class RoleValidator {
  static validateCreate(dto) {
    const { name, role_type } = dto;
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      throw ApiError.badRequest('Role name must be at least 2 characters', 'VALIDATION_ERROR');
    }
    if (role_type && !VALID_ROLE_TYPES.includes(role_type)) {
      throw ApiError.badRequest(
        `Invalid role_type. Must be one of: ${VALID_ROLE_TYPES.join(', ')}`,
        'VALIDATION_ERROR',
      );
    }
  }

  static validateUpdate(dto) {
    if (dto.name !== undefined) {
      if (typeof dto.name !== 'string' || dto.name.trim().length < 2) {
        throw ApiError.badRequest('Role name must be at least 2 characters', 'VALIDATION_ERROR');
      }
    }
    if (dto.is_active !== undefined && typeof dto.is_active !== 'boolean') {
      throw ApiError.badRequest('is_active must be a boolean', 'VALIDATION_ERROR');
    }
  }

  static validateUuid(val, fieldName = 'uuid') {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!val || !uuidRegex.test(val)) {
      throw ApiError.badRequest(`Invalid ${fieldName}`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = RoleValidator;
