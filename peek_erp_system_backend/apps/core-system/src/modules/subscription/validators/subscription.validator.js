'use strict';

const ApiError = require('../../../utils/ApiError');
const { SUBSCRIPTION_STATUS } = require('../constants/subscription.constants');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CURRENCY_RE = /^[A-Z]{3}$/;

class SubscriptionValidator {
  static validateCreate(data = {}) {
    const required = ['business_id', 'subscription_plan_uuid', 'start_date', 'currency_code'];
    for (const field of required) {
      if (!data[field] || String(data[field]).trim() === '') {
        throw ApiError.badRequest(`'${field}' is required`, 'VALIDATION_ERROR');
      }
    }

    this.validateUuid(data.business_id, 'business_id');
    this.validateUuid(data.subscription_plan_uuid, 'subscription_plan_uuid');

    if (!CURRENCY_RE.test(data.currency_code)) {
      throw ApiError.badRequest(
        `'currency_code' must be a 3-letter ISO code (e.g. USD, LKR)`,
        'VALIDATION_ERROR',
      );
    }

    if (data.price_at_subscription !== undefined) {
      const price = parseFloat(data.price_at_subscription);
      if (isNaN(price) || price < 0) {
        throw ApiError.badRequest(
          `'price_at_subscription' must be a non-negative number`,
          'VALIDATION_ERROR',
        );
      }
    }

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

  static validateUpgradeDowngrade(data = {}) {
    if (!data.subscription_plan_uuid || !UUID_RE.test(data.subscription_plan_uuid)) {
      throw ApiError.badRequest(
        `'subscription_plan_uuid' must be a valid UUID`,
        'VALIDATION_ERROR',
      );
    }
  }

  static validateCancel(data = {}) {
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
