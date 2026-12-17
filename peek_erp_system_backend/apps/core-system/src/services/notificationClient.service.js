'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Notification Client Service
// Fire-and-forget HTTP client for internal notification service (port 3003).
// Failures are logged but NEVER propagated — the notification pathway must
// never break the main business flow.
// ─────────────────────────────────────────────────────────────────────────────

const http = require('http');
const logger = require('../globals/logger');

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

module.exports = { sendNotification };
