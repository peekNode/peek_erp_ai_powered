// Internal-only route: other backend services send one SMS through it (e.g. a receipt to a
// customer). Protected by the gateway secret like every internal route. Each message is kept in
// sms_notifications, with the number encrypted.
const crypto = require('crypto');
const express = require('express');
const { NotificationEvent, SmsNotification } = require('../models');
const notifylk = require('../services/providers/notifylk.provider');
const logger = require('../globals/logger');

const router = express.Router();
const NO_USER = '00000000-0000-0000-0000-000000000000';

// POST /internal/sms/send  { to, message, event_type?, context?, user_id? }
router.post('/send', async (req, res) => {
  const { to, message, event_type, context, user_id } = req.body || {};
  if (!to || !message) return res.status(400).json({ error: 'to and message are required' });

  const result = await notifylk.send(to, message);
  if (result.status === 'skipped') {
    logger.info(`[SMS] Not sent to ${notifylk.maskPhone(notifylk.normalizePhone(to) || String(to))}: ${result.error}`);
    return res.status(200).json({ status: 'skipped', reason: result.error });
  }

  try {
    const notificationId = `sms_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const event = await NotificationEvent.create({
      notification_id: notificationId,
      event_type: event_type || 'sms',
      actor_type: 'service',
      context: context || {},
      processed_at: new Date(),
    });
    await SmsNotification.create({
      notification_id: notificationId,
      event_id: event.uuid,
      user_id: user_id || NO_USER,
      phone_number: result.to,
      body: String(message),
      status: result.status,
      attempt_count: 1,
      last_attempt_at: new Date(),
      segments: result.segments,
      error: result.error ? String(typeof result.error === 'string' ? result.error : JSON.stringify(result.error)) : null,
    });
  } catch (e) {
    logger.warn(`[SMS] Could not record the message: ${e.message}`);
  }

  if (result.status === 'sent') logger.info(`[SMS] Sent to ${notifylk.maskPhone(result.to)}`);
  else logger.warn(`[SMS] Failed for ${notifylk.maskPhone(result.to)}: ${JSON.stringify(result.error)}`);
  return res.status(200).json({ status: result.status });
});

module.exports = router;
