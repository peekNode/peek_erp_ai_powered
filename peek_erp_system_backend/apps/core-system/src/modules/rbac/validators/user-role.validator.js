const ApiError = require('../../../utils/ApiError');

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class UserRoleValidator {
  /**
   * Accept the frontend's camelCase names (userId, roleId, branchId) as aliases
   * of the API's snake_case fields. Returns a new snake_case object.
   */
  static normalizeAssign(body = {}) {
    const dto = { ...body };
    if (!dto.target_user_uuid) dto.target_user_uuid = body.userId || body.user_uuid;
    if (!dto.role_uuid) dto.role_uuid = body.roleId;
    if (!dto.branch_uuid && body.branchId) dto.branch_uuid = body.branchId;
    if (!dto.expires_at && body.expiresAt) dto.expires_at = body.expiresAt;
    if (!dto.business_uuid && body.businessId) dto.business_uuid = body.businessId;
    delete dto.userId;
    delete dto.user_uuid;
    delete dto.roleId;
    delete dto.branchId;
    delete dto.businessId;
    delete dto.expiresAt;
    return dto;
  }

  /**
   * Validate and normalize GET /user-roles filters (snake_case or camelCase).
   * @returns {{ user_uuid?: string, role_uuid?: string, branch_uuid?: string }}
   */
  static validateListQuery(query = {}) {
    const filters = {
      user_uuid: query.user_uuid || query.userId,
      role_uuid: query.role_uuid || query.roleId,
      branch_uuid: query.branch_uuid || query.branchId,
    };
    for (const [key, value] of Object.entries(filters)) {
      if (value === undefined) {
        delete filters[key];
      } else if (typeof value !== 'string' || !uuidRegex.test(value)) {
        throw ApiError.badRequest(`${key} must be a valid UUID`, 'VALIDATION_ERROR');
      }
    }
    return filters;
  }

  static validateUuidParam(value, name = 'uuid') {
    if (!value || !uuidRegex.test(value)) {
      throw ApiError.badRequest(`Valid ${name} is required`, 'VALIDATION_ERROR');
    }
  }

  static validateAssign(dto) {
    const { target_user_uuid, role_uuid } = dto;
    if (!target_user_uuid || !uuidRegex.test(target_user_uuid)) {
      throw ApiError.badRequest('Valid target_user_uuid is required', 'VALIDATION_ERROR');
    }
    if (!role_uuid || !uuidRegex.test(role_uuid)) {
      throw ApiError.badRequest('Valid role_uuid is required', 'VALIDATION_ERROR');
    }
    if (dto.expires_at && isNaN(Date.parse(dto.expires_at))) {
      throw ApiError.badRequest('expires_at must be a valid ISO date string', 'VALIDATION_ERROR');
    }
  }

  static validateRevoke(dto) {
    const { target_user_uuid, role_uuid } = dto;
    if (!target_user_uuid || !uuidRegex.test(target_user_uuid)) {
      throw ApiError.badRequest('Valid target_user_uuid is required', 'VALIDATION_ERROR');
    }
    if (!role_uuid || !uuidRegex.test(role_uuid)) {
      throw ApiError.badRequest('Valid role_uuid is required', 'VALIDATION_ERROR');
    }
  }
}

module.exports = UserRoleValidator;
