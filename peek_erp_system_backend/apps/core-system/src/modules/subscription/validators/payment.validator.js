'use strict';

const ApiError = require('../../../utils/ApiError');
const { PAYMENT_METHOD, PAYMENT_PROVIDER } = require('../constants/subscription.constants');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class PaymentValidator {
  static validateCreate(data = {}) {
    const required = [
      'business_id',
      'subscription_uuid',
      'amount',
      'payment_method',
      'payment_provider',
      'payment_date',
    ];
    for (const field of required) {
      if (data[field] === undefined || data[field] === null || String(data[field]).trim() === '') {
        throw ApiError.badRequest(`'${field}' is required`, 'VALIDATION_ERROR');
      }
    }

    this.validateUuid(data.business_id, 'business_id');
    this.validateUuid(data.subscription_uuid, 'subscription_uuid');

    const amount = parseFloat(data.amount);
    if (isNaN(amount) || amount <= 0) {
      throw ApiError.badRequest(`'amount' must be a positive number`, 'VALIDATION_ERROR');
    }

    if (!Object.values(PAYMENT_METHOD).includes(data.payment_method)) {
      throw ApiError.badRequest(
        `'payment_method' must be one of: ${Object.values(PAYMENT_METHOD).join(', ')}`,
        'VALIDATION_ERROR',
      );
    }

    if (!Object.values(PAYMENT_PROVIDER).includes(data.payment_provider)) {
      throw ApiError.badRequest(
        `'payment_provider' must be one of: ${Object.values(PAYMENT_PROVIDER).join(', ')}`,
        'VALIDATION_ERROR',
      );
    }

    if (isNaN(Date.parse(data.payment_date))) {
      throw ApiError.badRequest(`'payment_date' must be a valid ISO date`, 'VALIDATION_ERROR');
    }
  }

  static validateRefund(data = {}) {
    if (data.refund_amount !== undefined) {
      const amt = parseFloat(data.refund_amount);
      if (isNaN(amt) || amt <= 0) {
        throw ApiError.badRequest(`'refund_amount' must be a positive number`, 'VALIDATION_ERROR');
      }
    }

    if (data.reason !== undefined && typeof data.reason !== 'string') {
      throw ApiError.badRequest(`'reason' must be a string`, 'VALIDATION_ERROR');
    }
  }

  static validateUuid(uuid, label = 'uuid') {
    if (!uuid || !UUID_RE.test(uuid)) {
      throw ApiError.badRequest(`'${label}' must be a valid UUID`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = PaymentValidator;
