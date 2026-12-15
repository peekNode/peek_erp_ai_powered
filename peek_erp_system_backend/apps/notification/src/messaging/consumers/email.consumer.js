const { getChannel, QUEUES } = require('../rabbitmq');
const { EmailNotification } = require('../../models');
const crypto = require('crypto');
const logger = require('../../globals/logger');

const MAX_ATTEMPTS = 5;

async function consumeEmail() {
  const channel = getChannel();

  channel.consume(QUEUES.EMAIL, async (msg) => {
    if (!msg) return;

    let { notification_id, event_uuid, target, context } = JSON.parse(msg.content.toString());

    let { 'x-death': xDeath } = msg.properties.headers || {};
    let attempts = xDeath && xDeath.length > 0 ? xDeath[0].count : 0;

    if (attempts >= MAX_ATTEMPTS) {
      logger.error(`[EMAIL Consumer] Max attempts reached for ${notification_id}.`);
      channel.ack(msg);
      return;
    }

    try {
      logger.info(`[EMAIL Consumer] Processing ${notification_id} (Attempt ${attempts + 1})`);

      const dummyEmail = 'user@example.com';

      // Insert matching strict schema
      const emailRecord = await EmailNotification.create({
        notification_id: notification_id,
        event_id: event_uuid,
        user_id: target.user_uuid || '00000000-0000-0000-0000-000000000000',
        to_email: dummyEmail,
        from_email: 'noreply@peekerp.com',
        subject: context.title || 'Notification',
        text_body: context.body || 'No content provided',
        status: 'pending',
        attempt_count: attempts + 1,
        last_attempt_at: new Date(),
      });

      if (process.env.SIMULATE_DELIVERY_FAILURES === 'true' && Math.random() < 0.1) {
        throw new Error('Simulated SMTP Relaying Timeout');
      }

      // Success
      await emailRecord.update({
        status: 'delivered',
        delivered_at: new Date(),
        provider_message_id: 'MSG-' + crypto.randomUUID(),
      });

      channel.ack(msg);
      logger.info(`[EMAIL Consumer] ✅ Delivered ${notification_id}`);
    } catch (error) {
      logger.error(`[EMAIL Consumer] ❌ Failed to process ${notification_id}: ${error.message}`);
      channel.nack(msg, false, false);
    }
  });
}

module.exports = { consumeEmail };
