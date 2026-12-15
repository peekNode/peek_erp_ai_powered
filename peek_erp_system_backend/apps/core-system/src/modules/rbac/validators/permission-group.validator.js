const ApiError = require('../../../utils/ApiError');

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class PermissionGroupValidator {
  static validateUuid(val, fieldName = 'uuid') {
    if (!val || !uuidRegex.test(val)) {
      throw ApiError.badRequest(`Invalid ${fieldName}`, 'VALIDATION_ERROR');
    }
  }

  static validateCreate(dto) {
    if (!dto.name || typeof dto.name !== 'string' || dto.name.trim().length < 2) {
      throw ApiError.badRequest('Group name must be at least 2 characters', 'VALIDATION_ERROR');
    }
    if (
      dto.description !== undefined &&
      dto.description !== null &&
      typeof dto.description !== 'string'
    ) {
      throw ApiError.badRequest('description must be a string', 'VALIDATION_ERROR');
    }
  }

  static validateUpdate(dto) {
    if (dto.name !== undefined) {
      if (typeof dto.name !== 'string' || dto.name.trim().length < 2) {
        throw ApiError.badRequest('Group name must be at least 2 characters', 'VALIDATION_ERROR');
      }
    }
    if (
      dto.description !== undefined &&
      dto.description !== null &&
      typeof dto.description !== 'string'
    ) {
      throw ApiError.badRequest('description must be a string', 'VALIDATION_ERROR');
    }
  }

  static validatePermissionLink(dto) {
    if (!dto.permission_uuid || !uuidRegex.test(dto.permission_uuid)) {
      throw ApiError.badRequest('Valid permission_uuid is required', 'VALIDATION_ERROR');
    }
  }

  static validateRoleGroupAssign(dto) {
    if (!dto.group_uuid || !uuidRegex.test(dto.group_uuid)) {
      throw ApiError.badRequest('Valid group_uuid is required', 'VALIDATION_ERROR');
    }
  }
}

module.exports = PermissionGroupValidator;
