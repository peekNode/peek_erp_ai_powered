const { getChannel, QUEUES } = require('../rabbitmq');
const { NotificationEvent } = require('../../models');
const crypto = require('crypto');
const logger = require('../../globals/logger');

class NotificationProducer {
  /**
   * Generates a unique event inside notification_events and dispatches targeted sub-messages to RabbitMQ queues
   * @param {Object} payload { title, body, event_type, context, targets: [{user_id...}] }
   * @param {Array} channels ['sms', 'email', 'push']
   * @param {Object} user
   */
  static async publish(payload, channels = [], user) {
    const channel = getChannel();

    // Create base correlation ID for exact tracing.
    // The exact schema calls for notification_id to be cross-channel
    const notificationId = `notif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    // Create Base Event
    const event = await NotificationEvent.create({
      notification_id: notificationId,
      event_type: payload.event_type || 'generic_trigger',
      actor_id: user ? user.user_uuid : null,
      actor_type: user ? 'user' : 'system',
      context: payload.context || { title: payload.title, body: payload.message },
      // template_id: // Optional template integration
    });

    // We generate RabbitMQ payload specifically for queue consumers
    const rmqPayload = Buffer.from(
      JSON.stringify({
        notification_id: notificationId,
        event_uuid: event.uuid,
        target: payload.target,
        context: event.context,
      }),
    );

    if (channels.includes('push')) {
      channel.sendToQueue(QUEUES.PUSH, rmqPayload, { persistent: true });
      logger.info(`Message pushed to queue: ${QUEUES.PUSH}`);
    }

    if (channels.includes('sms')) {
      channel.sendToQueue(QUEUES.SMS, rmqPayload, { persistent: true });
      logger.info(`Message pushed to queue: ${QUEUES.SMS}`);
    }

    if (channels.includes('email')) {
      channel.sendToQueue(QUEUES.EMAIL, rmqPayload, { persistent: true });
      logger.info(`Message pushed to queue: ${QUEUES.EMAIL}`);
    }

    return event;
  }
}

module.exports = NotificationProducer;
