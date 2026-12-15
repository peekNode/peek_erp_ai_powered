const { getChannel, QUEUES } = require('../rabbitmq');
const { PushNotification } = require('../../models');
const { getIO } = require('../../sockets/notification.socket');
const logger = require('../../globals/logger');

// Max attempts before completely failing
const MAX_ATTEMPTS = 5;

async function consumePush() {
  const channel = getChannel();

  channel.consume(QUEUES.PUSH, async (msg) => {
    if (!msg) return;

    let { notification_id, event_uuid, target, context } = JSON.parse(msg.content.toString());

    // Extract retry counts
    let { 'x-death': xDeath } = msg.properties.headers || {};
    let attempts = 0;
    if (xDeath && xDeath.length > 0) {
      attempts = xDeath[0].count; // Number of times it was dead-lettered
    }

    if (attempts >= MAX_ATTEMPTS) {
      logger.error(
        `[PUSH Consumer] Max attempts reached for ${notification_id}. Discarding message.`,
      );
      channel.ack(msg); // Remove from queue entirely
      return;
    }

    try {
      logger.info(`[PUSH Consumer] Processing ${notification_id} (Attempt ${attempts + 1})`);

      // Mock getting device token from user microservice
      const dummyDeviceToken = 'fcm_mock_token_123xyz';

      // Record entry in schema
      const pushRecord = await PushNotification.create({
        notification_id: notification_id,
        event_id: event_uuid,
        user_id: target.user_uuid || '00000000-0000-0000-0000-000000000000', // Fallback
        device_token: dummyDeviceToken,
        title: context.title || 'Notification',
        body: context.body || 'No content provided',
        data: context,
        status: 'pending',
        attempt_count: attempts + 1,
        last_attempt_at: new Date(),
      });

      // Real-time WebSocket delivery — supports user, role, business, branch, and global rooms
      const io = getIO();
      const notifPayload = {
        uuid: pushRecord.uuid,
        title: context.title,
        body: context.body || context.message,
        type: context.type || 'PUSH',
        priority: context.priority || 'INFO',
        contextType: context.contextType || context.type || 'PUSH',
        metadata: context,
        createdAt: new Date().toISOString(),
      };

      if (target.user_uuid) {
        io.to(`user:${target.user_uuid}`).emit('notification:new', notifPayload);
      }
      if (target.role) {
        io.to(`role:${target.role}`).emit('notification:new', notifPayload);
      }
      if (target.business_uuid) {
        io.to(`business:${target.business_uuid}`).emit('notification:new', notifPayload);
      }
      if (target.branch_uuid) {
        io.to(`branch:${target.branch_uuid}`).emit('notification:new', notifPayload);
      }
      if (target.all_users) {
        io.emit('notification:new', notifPayload);
      }

      // Opt-in failure simulation for testing the retry pipeline (off by default)
      if (process.env.SIMULATE_DELIVERY_FAILURES === 'true' && Math.random() < 0.1) {
        throw new Error('Simulated Push API Timeout');
      }

      // Success
      await pushRecord.update({ status: 'delivered', delivered_at: new Date() });
      channel.ack(msg);
      logger.info(`[PUSH Consumer] ✅ Delivered ${notification_id}`);
    } catch (error) {
      logger.error(`[PUSH Consumer] ❌ Failed to process ${notification_id}: ${error.message}`);

      // We calculate next exponential interval internally handled by DLX TTL configuration
      // Or we can manually enforce NACK. Setting `requeue: false` routes it physically to the DLX.
      channel.nack(msg, false, false);
    }
  });
}

module.exports = { consumePush };
