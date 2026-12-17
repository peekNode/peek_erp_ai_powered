'use strict';

const ApiError = require('../../../utils/ApiError');
const { isDay } = require('../utils/period');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CURRENCY_RE = /^[A-Z]{3}$/;

class SubscriptionValidator {
  static validateCreate(data = {}) {
    const required = ['business_id', 'subscription_plan_uuid'];
    for (const field of required) {
      if (!data[field] || String(data[field]).trim() === '') {
        throw ApiError.badRequest(`'${field}' is required`, 'VALIDATION_ERROR');
      }
    }

    this.validateUuid(data.business_id, 'business_id');
    this.validateUuid(data.subscription_plan_uuid, 'subscription_plan_uuid');

    if (data.currency_code !== undefined && !CURRENCY_RE.test(data.currency_code)) {
      throw ApiError.badRequest(
        `'currency_code' must be a 3-letter ISO code (e.g. USD, LKR)`,
        'VALIDATION_ERROR',
      );
    }

    this.validateTerms(data);
    if (data.start_date !== undefined) this.validateDay(data.start_date, 'start_date');

    if (data.discount_percentage !== undefined) {
      const d = parseFloat(data.discount_percentage);
      if (isNaN(d) || d < 0 || d > 100) {
        throw ApiError.badRequest(
          `'discount_percentage' must be between 0 and 100`,
          'VALIDATION_ERROR',
        );
      }
    }

    if (data.tax_percentage !== undefined) {
      const t = parseFloat(data.tax_percentage);
      if (isNaN(t) || t < 0 || t > 100) {
        throw ApiError.badRequest(`'tax_percentage' must be between 0 and 100`, 'VALIDATION_ERROR');
      }
    }
  }

  /** Price, end date and limits, as the super admin may set them. */
  static validateTerms(data) {
    if (data.price_at_subscription !== undefined) {
      const price = Number(data.price_at_subscription);
      if (data.price_at_subscription === null || !Number.isFinite(price) || price < 0) {
        throw ApiError.badRequest(`'price_at_subscription' must be a non-negative number`, 'VALIDATION_ERROR');
      }
    }
    // null = without an end
    if (data.end_date !== undefined && data.end_date !== null) this.validateDay(data.end_date, 'end_date');
    if (data.limits !== undefined && data.limits !== null) {
      if (typeof data.limits !== 'object') throw ApiError.badRequest(`'limits' must be an object`, 'VALIDATION_ERROR');
      for (const key of ['max_users', 'max_branches', 'ai_monthly_tokens']) {
        this.validateLimit(data.limits[key], `limits.${key}`);
      }
    }
  }

  static validateDay(value, label) {
    if (!isDay(value)) throw ApiError.badRequest(`'${label}' must be a date (YYYY-MM-DD)`, 'VALIDATION_ERROR');
  }

  static validateLimit(value, label) {
    if (value === undefined || value === null) return;
    if (!Number.isInteger(value) || value < 0) {
      throw ApiError.badRequest(`'${label}' must be a whole number, or null for no limit`, 'VALIDATION_ERROR');
    }
  }

  static validateChange(data = {}) {
    if (data.subscription_plan_uuid !== undefined) {
      this.validateUuid(data.subscription_plan_uuid, 'subscription_plan_uuid');
    }
    this.validateTerms(data);
  }

  static validateRenew(data = {}) {
    const periods = data.periods === undefined ? 1 : data.periods;
    if (!Number.isInteger(periods) || periods < 1 || periods > 60) {
      throw ApiError.badRequest(`'periods' must be a whole number from 1 to 60`, 'VALIDATION_ERROR');
    }
    if (data.end_date) this.validateDay(data.end_date, 'end_date');
    const amount = data.amount ? Number(data.amount) : 0;
    if (!Number.isFinite(amount) || amount < 0) {
      throw ApiError.badRequest(`'amount' must be a non-negative number`, 'VALIDATION_ERROR');
    }
    const reference = data.reference ? String(data.reference).slice(0, 120) : null;
    return { periods, end_date: data.end_date || undefined, amount, reference };
  }

  static validateCancel(body) {
    const data = body || {};
    // cancellation_reason is optional, but if provided it must be a string
    if (data.cancellation_reason !== undefined && typeof data.cancellation_reason !== 'string') {
      throw ApiError.badRequest(`'cancellation_reason' must be a string`, 'VALIDATION_ERROR');
    }
  }

  static validateUuid(uuid, label = 'uuid') {
    if (!uuid || !UUID_RE.test(uuid)) {
      throw ApiError.badRequest(`'${label}' must be a valid UUID`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = SubscriptionValidator;
