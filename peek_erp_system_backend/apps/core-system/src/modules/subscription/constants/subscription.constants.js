'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Subscription & Payment — Centralized Constants
// Single source of truth for all ENUMs used across the subscription module.
// ─────────────────────────────────────────────────────────────────────────────

const PLAN_TYPE = Object.freeze({
  FREE: 'free',
  TRIAL: 'trial',
  PAID: 'paid',
  ENTERPRISE: 'enterprise',
});

const BILLING_CYCLE = Object.freeze({
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
  CUSTOM: 'custom',
});

const SUBSCRIPTION_STATUS = Object.freeze({
  TRIALING: 'trialing',
  ACTIVE: 'active',
  PAST_DUE: 'past_due',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
  SUSPENDED: 'suspended',
});

const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
  REFUNDED: 'refunded',
  CANCELLED: 'cancelled',
  OTHERS: 'others',
});

const PAYMENT_METHOD = Object.freeze({
  CARD: 'card',
  BANK_TRANSFER: 'bank_transfer',
  WALLET: 'wallet',
  MANUAL: 'manual',
});

const CARD_BRAND = Object.freeze({
  VISA: 'visa',
  MASTERCARD: 'mastercard',
  AMEX: 'amex',
  OTHER: 'other',
});

const PAYMENT_PROVIDER = Object.freeze({
  STRIPE: 'stripe',
  PAYPAL: 'paypal',
  INTERNAL: 'internal',
  OTHER: 'other',
});

const NOTIFICATION_TYPE = Object.freeze({
  SUBSCRIPTION_CREATED: 'SUBSCRIPTION_CREATED',
  TRIAL_ENDING_SOON: 'TRIAL_ENDING_SOON',
  PAYMENT_SUCCESS: 'PAYMENT_SUCCESS',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  GRACE_PERIOD_STARTED: 'GRACE_PERIOD_STARTED',
  SUBSCRIPTION_EXPIRED: 'SUBSCRIPTION_EXPIRED',
  SUBSCRIPTION_CANCELLED: 'SUBSCRIPTION_CANCELLED',
  SUBSCRIPTION_RENEWED: 'SUBSCRIPTION_RENEWED',
  BANK_TRANSFER_SUBMITTED: 'BANK_TRANSFER_SUBMITTED',
  BANK_TRANSFER_APPROVED: 'BANK_TRANSFER_APPROVED',
  BANK_TRANSFER_REJECTED: 'BANK_TRANSFER_REJECTED',
});

// Helper: days to add for next billing date based on billing cycle
const BILLING_CYCLE_DAYS = Object.freeze({
  [BILLING_CYCLE.MONTHLY]: 30,
  [BILLING_CYCLE.YEARLY]: 365,
  [BILLING_CYCLE.CUSTOM]: 0, // must be set manually
});

module.exports = {
  PLAN_TYPE,
  BILLING_CYCLE,
  SUBSCRIPTION_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHOD,
  CARD_BRAND,
  PAYMENT_PROVIDER,
  NOTIFICATION_TYPE,
  BILLING_CYCLE_DAYS,
};
