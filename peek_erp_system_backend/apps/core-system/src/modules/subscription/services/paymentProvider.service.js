'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Payment Provider Service — Mock Stripe-like Abstraction Layer
//
// Provides a consistent interface regardless of the underlying payment provider.
// The mock implementation simulates charges and refunds with configurable retry
// and failure simulation. Replace the _mockProvider internals with a real
// Stripe/PayPal SDK call to go live.
// ─────────────────────────────────────────────────────────────────────────────

const logger = require('../../../globals/logger');

// Config
const MAX_RETRIES = parseInt(process.env.PAYMENT_MAX_RETRIES || '3', 10);
const RETRY_BASE_DELAY_MS = parseInt(process.env.PAYMENT_RETRY_BASE_DELAY_MS || '500', 10);
const SIMULATE_FAILURE = process.env.PAYMENT_PROVIDER_SIMULATE_FAILURE === 'true';

/**
 * Exponential backoff delay helper.
 * @param {number} attempt - 0-based attempt index
 */
function _delay(attempt) {
  return new Promise((resolve) => setTimeout(resolve, RETRY_BASE_DELAY_MS * Math.pow(2, attempt)));
}

/**
 * Mock provider: simulates a charge against a card token.
 * @private
 */
async function _mockCreateCharge({ amount, currency, idempotencyKey, cardToken, metadata }) {
  if (SIMULATE_FAILURE) {
    throw new Error('[SIMULATED] Payment provider rejected the charge');
  }

  // Simulate network latency
  await _delay(0);

  return {
    transaction_id: `txn_mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    idempotency_key: idempotencyKey,
    status: 'succeeded',
    amount,
    currency,
    card_token: cardToken,
    provider: 'internal',
    processed_at: new Date().toISOString(),
    metadata: metadata || {},
  };
}

/**
 * Mock provider: simulates a refund.
 * @private
 */
async function _mockRefundCharge({ transactionId, amount, reason }) {
  if (SIMULATE_FAILURE) {
    throw new Error('[SIMULATED] Payment provider rejected the refund');
  }

  await _delay(0);

  return {
    refund_id: `ref_mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    transaction_id: transactionId,
    status: 'succeeded',
    amount,
    reason: reason || 'customer_request',
    refunded_at: new Date().toISOString(),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Attempt to create a charge with retries.
 *
 * @param {object} params
 * @param {number} params.amount             - Amount in smallest currency unit (e.g. dollars)
 * @param {string} params.currency           - 3-letter ISO code (e.g. 'USD')
 * @param {string} params.idempotencyKey     - Unique key to prevent duplicate charges
 * @param {string} [params.cardToken]        - Provider-specific card token
 * @param {object} [params.metadata]         - Additional metadata passed to provider
 * @returns {Promise<object>}                - Provider charge response
 */
async function createCharge(params) {
  let lastError;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const result = await _mockCreateCharge(params);
      logger.info('[PaymentProvider] Charge succeeded', {
        idempotencyKey: params.idempotencyKey,
        amount: params.amount,
        currency: params.currency,
        attempt: attempt + 1,
      });
      return result;
    } catch (err) {
      lastError = err;
      logger.warn('[PaymentProvider] Charge attempt failed', {
        idempotencyKey: params.idempotencyKey,
        attempt: attempt + 1,
        maxRetries: MAX_RETRIES,
        error: err.message,
      });

      // Do not retry on the last attempt
      if (attempt < MAX_RETRIES - 1) {
        await _delay(attempt);
      }
    }
  }

  logger.error('[PaymentProvider] All charge attempts exhausted', {
    idempotencyKey: params.idempotencyKey,
    error: lastError?.message,
  });

  throw new Error(`Payment charge failed after ${MAX_RETRIES} attempts: ${lastError?.message}`);
}

/**
 * Attempt to refund a charge with retries.
 *
 * @param {object} params
 * @param {string} params.transactionId      - Original provider transaction ID
 * @param {number} params.amount             - Amount to refund (partial or full)
 * @param {string} [params.reason]           - Refund reason (e.g. 'customer_request')
 * @returns {Promise<object>}                - Provider refund response
 */
async function refundCharge(params) {
  let lastError;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const result = await _mockRefundCharge(params);
      logger.info('[PaymentProvider] Refund succeeded', {
        transactionId: params.transactionId,
        amount: params.amount,
        attempt: attempt + 1,
      });
      return result;
    } catch (err) {
      lastError = err;
      logger.warn('[PaymentProvider] Refund attempt failed', {
        transactionId: params.transactionId,
        attempt: attempt + 1,
        error: err.message,
      });

      if (attempt < MAX_RETRIES - 1) {
        await _delay(attempt);
      }
    }
  }

  logger.error('[PaymentProvider] All refund attempts exhausted', {
    transactionId: params.transactionId,
    error: lastError?.message,
  });

  throw new Error(`Payment refund failed after ${MAX_RETRIES} attempts: ${lastError?.message}`);
}

module.exports = {
  createCharge,
  refundCharge,
};
