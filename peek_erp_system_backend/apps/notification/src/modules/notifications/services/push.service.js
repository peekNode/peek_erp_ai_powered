const { PushNotification } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const TemplateService = require('./template.service');
// To be implemented: websocket emitter helper
const { getIO } = require('../../../events/io');

class PushService {
  /**
   * Processes Push notification logic via WebSocket.
   * Can target by specific user_id, or globally by role_uuid.
   */
  static async processPush(eventRecord, templateId, targeting = {}) {
    const { user_id, role_uuid, is_global } = targeting;

    if (!user_id && !role_uuid && !is_global) return null;

    const { subject, body } = await TemplateService.compileTemplate(
      templateId,
      eventRecord.context,
    );

    // Save history record
    const pushRecord = await PushNotification.create({
      notification_id: eventRecord.notification_id,
      event_id: eventRecord.uuid,
      user_id: user_id || eventRecord.actor_id, // fallback
      title: subject || 'New Notification',
      body: body,
      data: eventRecord.context,
      status: 'pending',
    });

    try {
      console.log(`[PUSH] Emitting push notification: ${subject}`);

      const io = getIO();

      const payload = {
        notification_id: pushRecord.uuid,
        title: subject,
        body: body,
        data: eventRecord.context,
      };

      if (user_id) {
        console.log(`[PUSH] Targeting user_${user_id}`);
        io.to(`user_${user_id}`).emit('notification', payload);
      } else if (role_uuid) {
        console.log(`[PUSH] Targeting role_${role_uuid}`);
        io.to(`role_${role_uuid}`).emit('notification', payload);
      } else if (is_global) {
        console.log(`[PUSH] Targeting global authenticated_users`);
        io.to('authenticated_users').emit('notification', payload);
      }

      // Simulate success
      pushRecord.status = 'sent';
      pushRecord.attempt_count += 1;
      pushRecord.last_attempt_at = new Date();
      await pushRecord.save();

      return pushRecord;
    } catch (error) {
      pushRecord.status = 'failed';
      pushRecord.attempt_count += 1;
      pushRecord.last_attempt_at = new Date();
      pushRecord.error = error.message;
      await pushRecord.save();
      throw ApiError.internal(
        'Failed to send push notification',
        'PUSH_SEND_FAILED',
        error.message,
      );
    }
  }
}

module.exports = PushService;
