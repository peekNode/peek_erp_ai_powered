'use strict';
const ApiError = require('../../../utils/ApiError');

const CURRENCY_REGEX = /^[A-Z]{3}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

class BusinessValidator {
  static validateCreate(data = {}) {
    const required = [
      'name',
      'legal_name',
      'default_currency',
      'financial_year_start',
      'country',
      'address_line_1',
      'city',
    ];
    for (const field of required) {
      if (!data[field] || String(data[field]).trim() === '') {
        throw ApiError.badRequest(`'${field}' is required`, 'VALIDATION_ERROR');
      }
    }
    if (!CURRENCY_REGEX.test(data.default_currency)) {
      throw ApiError.badRequest(
        `'default_currency' must be a 3-letter ISO code (e.g. USD, LKR)`,
        'VALIDATION_ERROR',
      );
    }
    if (!DATE_REGEX.test(data.financial_year_start)) {
      throw ApiError.badRequest(`'financial_year_start' must be YYYY-MM-DD`, 'VALIDATION_ERROR');
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      throw ApiError.badRequest(`'email' is not valid`, 'VALIDATION_ERROR');
    }
  }

  static validateUpdate(data = {}) {
    if (Object.keys(data).length === 0) {
      throw ApiError.badRequest('At least one field is required for update', 'VALIDATION_ERROR');
    }
    if (data.default_currency && !CURRENCY_REGEX.test(data.default_currency)) {
      throw ApiError.badRequest(
        `'default_currency' must be a 3-letter ISO code`,
        'VALIDATION_ERROR',
      );
    }
    if (data.financial_year_start && !DATE_REGEX.test(data.financial_year_start)) {
      throw ApiError.badRequest(`'financial_year_start' must be YYYY-MM-DD`, 'VALIDATION_ERROR');
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      throw ApiError.badRequest(`'email' is not valid`, 'VALIDATION_ERROR');
    }
  }

  static validateUuid(uuid, label = 'uuid') {
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuid || !UUID_RE.test(uuid)) {
      throw ApiError.badRequest(`'${label}' must be a valid UUID`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = BusinessValidator;
