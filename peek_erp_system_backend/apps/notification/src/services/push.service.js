const { NotificationLog, Notification } = require('../models');
const { getIO } = require('../sockets/notification.socket');

class PushService {
  static async send(notification) {
    let log = await NotificationLog.create({
      notification_uuid: notification.uuid,
      channel: 'push',
      target_address: `${notification.target_type}:${notification.target_id}`,
      status: 'pending',
    });

    try {
      console.log(`[Push] Emitting WebSocket for Notification ${notification.uuid}...`);

      const io = getIO();
      const payload = {
        uuid: notification.uuid,
        title: notification.title,
        message: notification.message,
        metadata: notification.metadata,
        created_at: notification.created_at,
      };

      // Map target_type to Socket.io room logic that we defined in notification.socket.js
      let room = 'all_users';

      if (notification.target_type === 'user') {
        room = `user:${notification.target_id}`;
      } else if (notification.target_type === 'role') {
        room = `role:${notification.target_id}`;
      } else if (notification.target_type === 'business') {
        room = `business:${notification.target_id}`;
      } else if (notification.target_type === 'branch') {
        room = `branch:${notification.target_id}`;
      }

      console.log(`[Push] Emitting to room -> ${room}`);
      io.to(room).emit('notification', payload);

      log.status = 'sent';
      log.attempt_count += 1;
      log.last_attempt_at = new Date();
      await log.save();

      console.log(`[Push] WebSocket emitted Successfully for ${notification.uuid}`);

      // If all passed (simplified for demo. Real logic should evaluate all logs for this notification)
      await Notification.update({ status: 'sent' }, { where: { uuid: notification.uuid } });

      return log;
    } catch (error) {
      console.error(`[Push] Failed: ${error.message}`);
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

module.exports = PushService;
