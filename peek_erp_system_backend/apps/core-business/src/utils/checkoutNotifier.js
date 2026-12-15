// Fire-and-forget helper that asks the notification service to push a Socket.io
// event to a specific room.  Failures are logged but never propagated.
const http = require('http');
const logger = require('../globals/logger');

const NOTIF_HOST = process.env.NOTIFICATION_SERVICE_HOST || 'localhost';
const NOTIF_PORT = parseInt(process.env.NOTIFICATION_SERVICE_PORT || '3003', 10);
const GATEWAY_SECRET = process.env.GATEWAY_SECRET || 'peek-erp-gateway-secret-2025';

function emitCheckoutEvent(room, event, payload) {
  setImmediate(() => {
    const body = JSON.stringify({ room, event, payload });

    const req = http.request(
      {
        hostname: NOTIF_HOST,
        port: NOTIF_PORT,
        path: '/internal/socket/emit',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'x-gateway-secret': GATEWAY_SECRET,
        },
      },
      (res) => res.resume(),
    );

    req.on('error', (err) =>
      logger.warn(`[CheckoutNotifier] emit failed (non-critical): ${err.message}`),
    );
    req.setTimeout(3000, () => req.destroy());
    req.write(body);
    req.end();
  });
}

module.exports = { emitCheckoutEvent };
