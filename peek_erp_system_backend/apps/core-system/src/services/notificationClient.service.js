'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Notification Client Service
// Fire-and-forget HTTP client for internal notification service (port 3003).
// Failures are logged but NEVER propagated — the notification pathway must
// never break the main business flow.
// ─────────────────────────────────────────────────────────────────────────────

const http = require('http');
const logger = require('../globals/logger');

const { NOTIFICATION_TYPE } = require('../modules/subscription/constants/subscription.constants');

const NOTIFICATION_SERVICE_HOST = process.env.NOTIFICATION_SERVICE_HOST || 'localhost';
const NOTIFICATION_SERVICE_PORT = parseInt(process.env.NOTIFICATION_SERVICE_PORT || '3003', 10);
const NOTIFICATION_PATH = '/api/v1/notifications/send';

/**
 * Send a notification to the internal notification service.
 * Non-blocking: do NOT await this in critical paths.
 *
 * @param {object} payload
 * @param {string} payload.business_id
 * @param {string} payload.type         - NOTIFICATION_TYPE constant
 * @param {string} payload.title
 * @param {string} payload.message
 * @param {object} [payload.metadata]
 */
function sendNotification(payload) {
  // Async fire-and-forget — intentionally NOT returning a Promise to callers
  setImmediate(() => {
    _dispatch(payload).catch((err) => {
      logger.warn('[NotificationClient] Dispatch failed — non-critical', {
        type: payload.type,
        business_id: payload.business_id,
        error: err.message,
      });
    });
  });
}

/**
 * Internal dispatcher — wraps the HTTP call.
 * @private
 */
async function _dispatch(payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      title: payload.title,
      message: payload.message,
      channels: ['push'],
      target: {
        business_uuid: payload.business_id,
      },
      meta: {
        push_event: payload.type,
        ...payload.metadata,
      },
    });

    const options = {
      hostname: NOTIFICATION_SERVICE_HOST,
      port: NOTIFICATION_SERVICE_PORT,
      path: NOTIFICATION_PATH,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        // Internal gateway secret so the notification service accepts the request
        'x-gateway-secret': process.env.GATEWAY_SECRET || 'peek-erp-gateway-secret-2025',
      },
    };

    const req = http.request(options, (res) => {
      res.resume(); // drain the response so the socket is freed
      resolve({ statusCode: res.statusCode });
    });

    req.on('error', reject);
    req.setTimeout(5000, () => {
      req.destroy(new Error('Notification request timed out'));
    });

    req.write(body);
    req.end();
  });
}

// ─── Named helpers for each notification event ───────────────────────────────

function notifySubscriptionCreated(businessId, planName) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.SUBSCRIPTION_CREATED,
    title: 'Subscription Activated',
    message: `Your subscription to the ${planName} plan has been activated.`,
    metadata: { plan_name: planName },
  });
}

function notifyTrialEndingSoon(businessId, planName, trialEndsAt) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.TRIAL_ENDING_SOON,
    title: 'Trial Ending Soon',
    message: `Your trial for the ${planName} plan ends on ${trialEndsAt}.`,
    metadata: { plan_name: planName, trial_ends_at: trialEndsAt },
  });
}

function notifyPaymentSuccess(businessId, amount, currency) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.PAYMENT_SUCCESS,
    title: 'Payment Successful',
    message: `Your payment of ${currency} ${amount} was processed successfully.`,
    metadata: { amount, currency },
  });
}

function notifyPaymentFailed(businessId, amount, currency, reason) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.PAYMENT_FAILED,
    title: 'Payment Failed',
    message: `Your payment of ${currency} ${amount} could not be processed. Reason: ${reason}`,
    metadata: { amount, currency, reason },
  });
}

function notifyGracePeriodStarted(businessId, gracePeriodEndsAt) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.GRACE_PERIOD_STARTED,
    title: 'Grace Period Started',
    message: `Your subscription is past due. You have until ${gracePeriodEndsAt} to renew before it expires.`,
    metadata: { grace_period_ends_at: gracePeriodEndsAt },
  });
}

function notifySubscriptionExpired(businessId) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.SUBSCRIPTION_EXPIRED,
    title: 'Subscription Expired',
    message: 'Your subscription has expired. Please renew to continue using the service.',
  });
}

function notifySubscriptionCancelled(businessId, cancelledAt) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.SUBSCRIPTION_CANCELLED,
    title: 'Subscription Cancelled',
    message: `Your subscription has been cancelled on ${cancelledAt}.`,
    metadata: { cancelled_at: cancelledAt },
  });
}

function notifySubscriptionRenewed(businessId, planName, nextBillingDate) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.SUBSCRIPTION_RENEWED,
    title: 'Subscription Renewed',
    message: `Your ${planName} subscription has been renewed. Next billing date: ${nextBillingDate}.`,
    metadata: { plan_name: planName, next_billing_date: nextBillingDate },
  });
}

function notifyBankTransferSubmitted(businessId, amount, currency) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.BANK_TRANSFER_SUBMITTED,
    title: 'Bank Transfer Submitted',
    message: `Your bank transfer submission for ${currency} ${amount} is pending review.`,
    metadata: { amount, currency },
  });
}

function notifyBankTransferApproved(businessId, amount, currency) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.BANK_TRANSFER_APPROVED,
    title: 'Bank Transfer Approved',
    message: `Your bank transfer payment of ${currency} ${amount} was approved and your subscription is now active.`,
    metadata: { amount, currency },
  });
}

function notifyBankTransferRejected(businessId, reason) {
  sendNotification({
    business_id: businessId,
    type: NOTIFICATION_TYPE.BANK_TRANSFER_REJECTED,
    title: 'Bank Transfer Rejected',
    message:
      `Your bank transfer submission was rejected. ${reason ? `Reason: ${reason}` : ''}`.trim(),
    metadata: { reason: reason || null },
  });
}

module.exports = {
  sendNotification,
  notifySubscriptionCreated,
  notifyTrialEndingSoon,
  notifyPaymentSuccess,
  notifyPaymentFailed,
  notifyGracePeriodStarted,
  notifySubscriptionExpired,
  notifySubscriptionCancelled,
  notifySubscriptionRenewed,
  notifyBankTransferSubmitted,
  notifyBankTransferApproved,
  notifyBankTransferRejected,
};
