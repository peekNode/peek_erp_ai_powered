const { NotificationLog, Notification } = require('../models');

// const nodemailer = require('nodemailer');

class EmailService {
  static async send(notification) {
    let log = await NotificationLog.create({
      notification_uuid: notification.uuid,
      channel: 'email',
      target_address: notification.target_id, // Resolving ID to email happens earlier
      status: 'pending',
    });

    try {
      console.log(`[Email] Sending Email for Notification ${notification.uuid}...`);

      // MOCK EMAIL LOGIC (Nodemailer config here)
      // let transporter = nodemailer.createTransport({...})
      // await transporter.sendMail(...)
      await new Promise((resolve) => setTimeout(resolve, 800));

      log.status = 'sent';
      log.attempt_count += 1;
      log.last_attempt_at = new Date();
      await log.save();

      console.log(`[Email] Email Sent Successfully for ${notification.uuid}`);
      return log;
    } catch (error) {
      console.error(`[Email] Failed: ${error.message}`);
      log.status = 'failed';
      log.error_message = error.message;
      log.attempt_count += 1;
      log.last_attempt_at = new Date();
      await log.save();

      await Notification.update({ status: 'partial' }, { where: { uuid: notification.uuid } });
      throw error;
    }
  }
}

module.exports = EmailService;
