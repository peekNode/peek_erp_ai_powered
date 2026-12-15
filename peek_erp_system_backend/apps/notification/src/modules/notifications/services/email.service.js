const { EmailNotification } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const TemplateService = require('./template.service');

// Mock email transport integration (e.g. NodeMailer / SendGrid)
class EmailService {
  /**
   * Processes email notification logic
   */
  static async processEmail(eventRecord, templateId, toEmail, fromEmail = 'noreply@peek.com') {
    if (!toEmail) return null;

    const { subject, body } = await TemplateService.compileTemplate(
      templateId,
      eventRecord.context,
    );

    const emailRecord = await EmailNotification.create({
      notification_id: eventRecord.notification_id,
      event_id: eventRecord.uuid,
      user_id: eventRecord.actor_id, // If specific user. Adjust based on context.
      to_email: toEmail,
      from_email: fromEmail,
      subject: subject || 'Notification',
      text_body: body,
      status: 'pending',
    });

    try {
      // TODO: Replace with real email provider logic (SendGrid, SES, Mailgun)
      console.log(`[EMAIL] Processing email to ${toEmail}: ${subject}`);

      // Simulate success
      emailRecord.status = 'sent';
      emailRecord.provider_message_id = `mock_email_${Date.now()}`;
      emailRecord.attempt_count += 1;
      emailRecord.last_attempt_at = new Date();
      await emailRecord.save();

      return emailRecord;
    } catch (error) {
      emailRecord.status = 'failed';
      emailRecord.attempt_count += 1;
      emailRecord.last_attempt_at = new Date();
      emailRecord.error = error.message;
      await emailRecord.save();
      throw ApiError.internal('Failed to send email', 'EMAIL_SEND_FAILED', error.message);
    }
  }
}

module.exports = EmailService;
