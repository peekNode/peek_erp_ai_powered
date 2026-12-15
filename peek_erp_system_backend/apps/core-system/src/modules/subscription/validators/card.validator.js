'use strict';

const ApiError = require('../../../utils/ApiError');
const { CARD_BRAND, PAYMENT_PROVIDER } = require('../constants/subscription.constants');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class CardValidator {
  static validateAdd(data = {}) {
    const required = [
      'business_id',
      'card_holder_name',
      'last_four_digits',
      'brand',
      'expiry_month',
      'expiry_year',
      'provider_token',
      'payment_provider',
    ];
    for (const field of required) {
      if (data[field] === undefined || data[field] === null || String(data[field]).trim() === '') {
        throw ApiError.badRequest(`'${field}' is required`, 'VALIDATION_ERROR');
      }
    }

    this.validateUuid(data.business_id, 'business_id');

    if (!/^\d{4}$/.test(String(data.last_four_digits))) {
      throw ApiError.badRequest(
        `'last_four_digits' must be exactly 4 numeric digits`,
        'VALIDATION_ERROR',
      );
    }

    if (!Object.values(CARD_BRAND).includes(data.brand)) {
      throw ApiError.badRequest(
        `'brand' must be one of: ${Object.values(CARD_BRAND).join(', ')}`,
        'VALIDATION_ERROR',
      );
    }

    const month = parseInt(data.expiry_month, 10);
    if (isNaN(month) || month < 1 || month > 12) {
      throw ApiError.badRequest(`'expiry_month' must be between 1 and 12`, 'VALIDATION_ERROR');
    }

    const year = parseInt(data.expiry_year, 10);
    const currentYear = new Date().getFullYear();
    if (isNaN(year) || year < currentYear) {
      throw ApiError.badRequest(
        `'expiry_year' must be current or future year (>= ${currentYear})`,
        'VALIDATION_ERROR',
      );
    }

    if (!Object.values(PAYMENT_PROVIDER).includes(data.payment_provider)) {
      throw ApiError.badRequest(
        `'payment_provider' must be one of: ${Object.values(PAYMENT_PROVIDER).join(', ')}`,
        'VALIDATION_ERROR',
      );
    }

    // Enforce: never accept raw card number, CVV, or full PAN
    if (data.card_number || data.cvv || data.full_pan) {
      throw ApiError.badRequest(
        `Raw card data is not allowed. Use 'provider_token' only.`,
        'RAW_CARD_DATA_FORBIDDEN',
      );
    }
  }

  static validateUuid(uuid, label = 'uuid') {
    if (!uuid || !UUID_RE.test(uuid)) {
      throw ApiError.badRequest(`'${label}' must be a valid UUID`, 'VALIDATION_ERROR');
    }
  }
}

module.exports = CardValidator;
