'use strict';

const Stripe = require('stripe');
const ApiError = require('../../../utils/ApiError');

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw ApiError.badRequest(
      'Stripe is not configured (missing STRIPE_SECRET_KEY)',
      'STRIPE_NOT_CONFIGURED',
    );
  }
  return new Stripe(key, { apiVersion: '2024-06-20' });
}

function requireWebhookSecret() {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    throw ApiError.badRequest(
      'Stripe webhook is not configured (missing STRIPE_WEBHOOK_SECRET)',
      'STRIPE_NOT_CONFIGURED',
    );
  }
  return secret;
}

module.exports = {
  getStripe,
  requireWebhookSecret,
};
