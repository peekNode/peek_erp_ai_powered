const ApiError = require('../../../utils/ApiError');

class PermissionValidator {
  static validateCreate(dto) {
    const { layer, module: mod, resource, action } = dto;
    if (!layer || !mod || !resource || !action) {
      throw ApiError.badRequest(
        'layer, module, resource, and action are required',
        'VALIDATION_ERROR',
      );
    }
    const parts = [layer, mod, resource, action];
    for (const p of parts) {
      if (typeof p !== 'string' || p.trim().length === 0 || !/^[a-z_]+$/i.test(p)) {
        throw ApiError.badRequest(
          'layer, module, resource, and action must be non-empty strings containing only letters and underscores',
          'VALIDATION_ERROR',
        );
      }
    }
  }

  static validateUpdate(dto) {
    const allowed = ['layer', 'module', 'resource', 'action', 'description', 'is_active'];
    const keys = Object.keys(dto || {});
    if (!keys.length) {
      throw ApiError.badRequest('At least one field is required', 'VALIDATION_ERROR');
    }

    for (const key of keys) {
      if (!allowed.includes(key)) {
        throw ApiError.badRequest(`Unknown field: ${key}`, 'VALIDATION_ERROR');
      }
    }

    ['layer', 'module', 'resource', 'action'].forEach((field) => {
      if (dto[field] !== undefined) {
        if (
          typeof dto[field] !== 'string' ||
          dto[field].trim().length === 0 ||
          !/^[a-z_]+$/i.test(dto[field])
        ) {
          throw ApiError.badRequest(
            `${field} must be a non-empty string containing only letters and underscores`,
            'VALIDATION_ERROR',
          );
        }
      }
    });

    if (
      dto.description !== undefined &&
      dto.description !== null &&
      typeof dto.description !== 'string'
    ) {
      throw ApiError.badRequest('description must be a string', 'VALIDATION_ERROR');
    }
    if (dto.is_active !== undefined && typeof dto.is_active !== 'boolean') {
      throw ApiError.badRequest('is_active must be a boolean', 'VALIDATION_ERROR');
    }
  }

  static validateAssign(dto) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!dto.permission_uuid || !uuidRegex.test(dto.permission_uuid)) {
      throw ApiError.badRequest('Valid permission_uuid is required', 'VALIDATION_ERROR');
    }
  }

  static validateUuid(val, fieldName = 'uuid') {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!val || !uuidRegex.test(val)) {
      throw ApiError.badRequest(`Invalid ${fieldName}`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = PermissionValidator;
