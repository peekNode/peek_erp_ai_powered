'use strict';

const ApiError = require('../../../utils/ApiError');
const { PLAN_TYPE, BILLING_CYCLE, FEATURE_OPTIONS } = require('../constants/subscription.constants');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class SubscriptionPlanValidator {
  /** Limits and features; null means without a limit. */
  static validateContents(data) {
    for (const key of ['max_users', 'max_branches', 'trial_days', 'grace_period_days']) {
      const value = data[key];
      if (value === undefined || (value === null && key.startsWith('max_'))) continue;
      if (!Number.isInteger(Number(value)) || value === null || Number(value) < 0) {
        throw ApiError.badRequest(`'${key}' must be a whole number`, 'VALIDATION_ERROR');
      }
    }
    const features = data.feature_config;
    if (!features) return;
    for (const [key, allowed] of Object.entries(FEATURE_OPTIONS)) {
      if (features[key] !== undefined && !allowed.includes(features[key])) {
        throw ApiError.badRequest(`'${key}' must be one of: ${allowed.join(', ')}`, 'VALIDATION_ERROR');
      }
    }
    const tokens = features.ai_monthly_tokens;
    if (tokens !== undefined && tokens !== null && (!Number.isInteger(tokens) || tokens < 0)) {
      throw ApiError.badRequest(`'ai_monthly_tokens' must be a whole number`, 'VALIDATION_ERROR');
    }
  }

  static validateCreate(data = {}) {
    this.validateContents(data);
    const required = ['name', 'plan_type', 'billing_cycle'];
    for (const field of required) {
      if (!data[field] || String(data[field]).trim() === '') {
        throw ApiError.badRequest(`'${field}' is required`, 'VALIDATION_ERROR');
      }
    }

    if (!Object.values(PLAN_TYPE).includes(data.plan_type)) {
      throw ApiError.badRequest(
        `'plan_type' must be one of: ${Object.values(PLAN_TYPE).join(', ')}`,
        'VALIDATION_ERROR',
      );
    }

    if (!Object.values(BILLING_CYCLE).includes(data.billing_cycle)) {
      throw ApiError.badRequest(
        `'billing_cycle' must be one of: ${Object.values(BILLING_CYCLE).join(', ')}`,
        'VALIDATION_ERROR',
      );
    }

    if (data.price !== undefined && data.price !== null) {
      const price = parseFloat(data.price);
      if (isNaN(price) || price < 0) {
        throw ApiError.badRequest(`'price' must be a non-negative number`, 'VALIDATION_ERROR');
      }
    }

    if (data.version !== undefined) {
      const v = parseInt(data.version, 10);
      if (isNaN(v) || v < 1) {
        throw ApiError.badRequest(`'version' must be a positive integer`, 'VALIDATION_ERROR');
      }
    }

    if (data.trial_days !== undefined) {
      const td = parseInt(data.trial_days, 10);
      if (isNaN(td) || td < 0) {
        throw ApiError.badRequest(
          `'trial_days' must be a non-negative integer`,
          'VALIDATION_ERROR',
        );
      }
    }

    if (data.grace_period_days !== undefined) {
      const gpd = parseInt(data.grace_period_days, 10);
      if (isNaN(gpd) || gpd < 0) {
        throw ApiError.badRequest(
          `'grace_period_days' must be a non-negative integer`,
          'VALIDATION_ERROR',
        );
      }
    }
  }

  static validateUpdate(data = {}) {
    this.validateContents(data);
    if (Object.keys(data).length === 0) {
      throw ApiError.badRequest('At least one field is required for update', 'VALIDATION_ERROR');
    }

    if (data.plan_type && !Object.values(PLAN_TYPE).includes(data.plan_type)) {
      throw ApiError.badRequest(
        `'plan_type' must be one of: ${Object.values(PLAN_TYPE).join(', ')}`,
        'VALIDATION_ERROR',
      );
    }

    if (data.billing_cycle && !Object.values(BILLING_CYCLE).includes(data.billing_cycle)) {
      throw ApiError.badRequest(
        `'billing_cycle' must be one of: ${Object.values(BILLING_CYCLE).join(', ')}`,
        'VALIDATION_ERROR',
      );
    }

    if (data.price !== undefined && data.price !== null) {
      const price = parseFloat(data.price);
      if (isNaN(price) || price < 0) {
        throw ApiError.badRequest(`'price' must be a non-negative number`, 'VALIDATION_ERROR');
      }
    }
  }

  static validateUuid(uuid, label = 'uuid') {
    if (!uuid || !UUID_RE.test(uuid)) {
      throw ApiError.badRequest(`'${label}' must be a valid UUID`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = SubscriptionPlanValidator;
