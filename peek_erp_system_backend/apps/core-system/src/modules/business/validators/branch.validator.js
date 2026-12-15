'use strict';
const ApiError = require('../../../utils/ApiError');

const BRANCH_TYPES = ['main_branch', 'sub_branch', 'warehouse', 'others'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class BranchValidator {
  static validateCreate(data = {}) {
    const required = ['business_uuid', 'name', 'address_line_1', 'city', 'country'];
    for (const field of required) {
      if (!data[field] || String(data[field]).trim() === '') {
        throw ApiError.badRequest(`'${field}' is required`, 'VALIDATION_ERROR');
      }
    }
    if (!UUID_RE.test(data.business_uuid)) {
      throw ApiError.badRequest(`'business_uuid' must be a valid UUID`, 'VALIDATION_ERROR');
    }
    if (data.branch_type && !BRANCH_TYPES.includes(data.branch_type)) {
      throw ApiError.badRequest(
        `'branch_type' must be one of: ${BRANCH_TYPES.join(', ')}`,
        'VALIDATION_ERROR',
      );
    }
    if (data.status && !['active', 'inactive'].includes(data.status)) {
      throw ApiError.badRequest(`'status' must be active or inactive`, 'VALIDATION_ERROR');
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      throw ApiError.badRequest(`'email' is not valid`, 'VALIDATION_ERROR');
    }
  }

  static validateUpdate(data = {}) {
    if (Object.keys(data).length === 0) {
      throw ApiError.badRequest('At least one field is required for update', 'VALIDATION_ERROR');
    }
    if (data.branch_type && !BRANCH_TYPES.includes(data.branch_type)) {
      throw ApiError.badRequest(
        `'branch_type' must be one of: ${BRANCH_TYPES.join(', ')}`,
        'VALIDATION_ERROR',
      );
    }
    if (data.status && !['active', 'inactive'].includes(data.status)) {
      throw ApiError.badRequest(`'status' must be active or inactive`, 'VALIDATION_ERROR');
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      throw ApiError.badRequest(`'email' is not valid`, 'VALIDATION_ERROR');
    }
  }

  static validateUuid(uuid, label = 'uuid') {
    if (!uuid || !UUID_RE.test(uuid)) {
      throw ApiError.badRequest(`'${label}' must be a valid UUID`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = BranchValidator;
