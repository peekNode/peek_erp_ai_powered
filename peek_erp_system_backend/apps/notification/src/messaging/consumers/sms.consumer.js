const { getChannel, QUEUES } = require('../rabbitmq');
const { SmsNotification } = require('../../models');
const logger = require('../../globals/logger');

const MAX_ATTEMPTS = 3; // Retry Control: Limit attempts (e.g., max 3)

async function consumeSms() {
  const channel = getChannel();

  channel.consume(QUEUES.SMS, async (msg) => {
    if (!msg) return;

    let { notification_id, event_uuid, target, context } = JSON.parse(msg.content.toString());

    // Extract retry counts
    let { 'x-death': xDeath } = msg.properties.headers || {};
    let attempts = 0;
    if (xDeath && xDeath.length > 0) {
      попытка = xDeath[0].count; // Number of times it was dead-lettered
      attempts = xDeath[0].count;
    }

    if (attempts >= MAX_ATTEMPTS) {
      logger.error(
        `[SMS Consumer] Max attempts reached for ${notification_id}. Discarding message.`,
      );
      channel.ack(msg); // Remove from queue entirely
      return;
    }

    try {
      logger.info(`[SMS Consumer] Processing ${notification_id} (Attempt ${attempts + 1})`);

      // Mock getting phone number from user microservice
      const dummyPhone = '+14155552671';

      // Record entry in schema exactly as specified by user
      const smsRecord = await SmsNotification.create({
        notification_id: notification_id,
        event_id: event_uuid,
        user_id: target.user_uuid || '00000000-0000-0000-0000-000000000000', // Fallback
        phone_number: dummyPhone,
        body: context.body || 'No content provided',
        status: 'pending',
        attempt_count: attempts + 1,
        last_attempt_at: new Date(),
      });

      // Simulation of Real-time External SMS action (Twilio)
      if (process.env.SIMULATE_DELIVERY_FAILURES === 'true' && Math.random() < 0.1) {
        throw new Error('Simulated SMS API Timeout/RateLimit');
      }

      // Success
      await smsRecord.update({
        status: 'delivered',
        delivered_at: new Date(),
        cost: 0.05,
        provider_message_id: 'SM' + Date.now(),
      });
      channel.ack(msg);
      logger.info(`[SMS Consumer] ✅ Delivered ${notification_id}`);
    } catch (error) {
      logger.error(`[SMS Consumer] ❌ Failed to process ${notification_id}: ${error.message}`);
      channel.nack(msg, false, false);
    }
  }); // Note: prefetch(1) should ideally be called before consume in production for load balancing
}

module.exports = { consumeSms };
