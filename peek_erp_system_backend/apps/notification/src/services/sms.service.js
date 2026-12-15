const { NotificationLog, Notification } = require('../models');

class SmsService {
  static async send(notification) {
    let log = await NotificationLog.create({
      notification_uuid: notification.uuid,
      channel: 'sms',
      target_address: notification.target_id, // Could require user MS fetch based on architecture
      status: 'pending',
    });

    try {
      console.log(`[SMS] Sending SMS for Notification ${notification.uuid}...`);

      // MOCK SMS PROVIDER LOGIC (e.g. Twilio)
      await new Promise((resolve) => setTimeout(resolve, 500)); // Simulate latency

      // Throw fake error ~10% of time for retry illustration
      if (Math.random() < 0.1) {
        throw new Error('Twilio API Timeout');
      }

      log.status = 'sent';
      log.attempt_count += 1;
      log.last_attempt_at = new Date();
      await log.save();

      console.log(`[SMS] SMS Sent Successfully for ${notification.uuid}`);
      return log;
    } catch (error) {
      console.error(`[SMS] Failed: ${error.message}`);
      log.status = 'failed';
      log.error_message = error.message;
      log.attempt_count += 1;
      log.last_attempt_at = new Date();
      await log.save();

      // Evaluate setting final Notification status
      await Notification.update({ status: 'partial' }, { where: { uuid: notification.uuid } });
      throw error;
    }
  }
}

module.exports = SmsService;
