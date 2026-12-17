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
  SUBSCRIPTION_ENDING_SOON: 'SUBSCRIPTION_ENDING_SOON',
  SUBSCRIPTION_CHANGED: 'SUBSCRIPTION_CHANGED',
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

// How far a business may use the system, worked out from the dates of its subscription
const ACCESS_STATE = Object.freeze({
  NONE: 'none', // never had a subscription: may sign in to buy one, but not run the shop
  ACTIVE: 'active',
  ENDING_SOON: 'ending_soon',
  GRACE: 'grace', // ended, still works for some days
  BLOCKED: 'blocked', // grace period is over: nobody of the business can sign in
});

/** Plans are sold in this currency. */
const PLAN_CURRENCY = (process.env.SUBSCRIPTION_CURRENCY || 'LKR').toUpperCase();

/** Parts of the system that "core" plans do not include: module -> permission prefixes. */
const EXTRA_MODULES = Object.freeze({
  installments: ['BACKEND:RETAIL:INSTALLMENT:'],
  analytics: ['BACKEND:OVERVIEW:DAILY_ANALYTICS:'],
});

/** Values a plan can have in `feature_config`. A plan without them includes everything. */
const FEATURE_OPTIONS = Object.freeze({
  modules: ['core', 'all'],
  reports: ['basic', 'advanced', 'dedicated'],
  support: ['standard', 'priority', 'dedicated'],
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
  ACCESS_STATE,
  PLAN_CURRENCY,
  EXTRA_MODULES,
  FEATURE_OPTIONS,
};
