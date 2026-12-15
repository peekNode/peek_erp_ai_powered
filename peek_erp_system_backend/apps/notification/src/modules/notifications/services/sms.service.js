const { SmsNotification } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const TemplateService = require('./template.service');

// Mock SMS transport integration (e.g. Twilio / SNS)
class SmsService {
  /**
   * Processes SMS notification logic
   */
  static async processSms(eventRecord, templateId, phoneNumber) {
    if (!phoneNumber) return null;

    const { body } = await TemplateService.compileTemplate(templateId, eventRecord.context);

    // Calculate segments (160 chars per segment standard)
    const segments = Math.max(1, Math.ceil(body.length / 160));

    const smsRecord = await SmsNotification.create({
      notification_id: eventRecord.notification_id,
      event_id: eventRecord.uuid,
      user_id: eventRecord.actor_id, // Adjust based on target criteria
      phone_number: phoneNumber,
      body: body,
      segments: segments,
      status: 'pending',
    });

    try {
      // TODO: Replace with real SMS provider logic (Twilio, AWS SNS)
      console.log(`[SMS] Processing SMS to ${phoneNumber}: ${body.substring(0, 30)}...`);

      // Simulate success
      smsRecord.status = 'sent';
      smsRecord.provider_message_id = `mock_sms_${Date.now()}`;
      smsRecord.attempt_count += 1;
      smsRecord.cost = segments * 0.05; // 5 cents per segment as mock
      smsRecord.last_attempt_at = new Date();
      await smsRecord.save();

      return smsRecord;
    } catch (error) {
      smsRecord.status = 'failed';
      smsRecord.attempt_count += 1;
      smsRecord.last_attempt_at = new Date();
      smsRecord.error = error.message;
      await smsRecord.save();
      throw ApiError.internal('Failed to send SMS', 'SMS_SEND_FAILED', error.message);
    }
  }
}

module.exports = SmsService;
