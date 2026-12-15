const { Op } = require('sequelize');
const NotificationProducer = require('../messaging/producers/notification.producer');
const { NotificationEvent, PushNotification } = require('../models');

class NotificationService {
  /**
   * Process incoming send request, create Base Event Record and fire RabbitMQ payload
   */
  static async processAndSend(payload, user) {
    const { title, message, channels, target, meta } = payload;

    // Clean target down to expected formats
    const targetPayload = {
      user_uuid: target.user_uuid,
      role: target.role,
      business_uuid: target.business_uuid,
      branch_uuid: target.branch_uuid,
      all_users: target.all_users,
    };

    // Dispatch immediately to RabbitMQ which creates the resilient Event record
    const event = await NotificationProducer.publish(
      {
        title,
        message,
        event_type: meta?.push_event || 'api_trigger',
        // title/body must be in the context: it is all the channel consumers receive
        context: { title, body: message, ...(meta || {}) },
        target: targetPayload,
      },
      channels,
      user,
    );

    return event;
  }

  // =========================
  // USER NOTIFICATION APIs
  // =========================

  static async getUserNotifications(userId) {
    return await PushNotification.findAll({
      where: { user_id: userId },
      order: [['created_at', 'DESC']],
      limit: 50,
    });
  }

  static async markAllAsRead(userId) {
    const [updatedCount] = await PushNotification.update(
      { status: 'read', read_at: new Date() },
      {
        where: {
          user_id: userId,
          status: { [Op.ne]: 'read' },
        },
      },
    );
    return { updatedCount };
  }

  static async markAsRead(uuid, userId) {
    const [updatedCount] = await PushNotification.update(
      { status: 'read', read_at: new Date() },
      { where: { uuid, user_id: userId } },
    );

    if (updatedCount === 0) {
      throw new Error('Notification not found or already read');
    }

    return { success: true };
  }

  // =========================
  // ADMIN / EVENT APIs
  // =========================

  static async createEvent(payload, user) {
    const { event_type, context, template_id } = payload;

    return await NotificationEvent.create({
      notification_id: `evt_${Date.now()}`,
      event_type,
      context,
      template_id,
      actor_id: user?.uuid,
      actor_type: user ? 'user' : 'system',
    });
  }

  static async getEventById(uuid) {
    return await NotificationEvent.findByPk(uuid, {
      include: ['PushNotifications', 'SmsNotifications', 'EmailNotifications'],
    });
  }

  // =========================
  // CHANNEL TRIGGERS
  // =========================

  static async triggerSms(payload) {
    return await NotificationProducer.publish(payload, ['sms']);
  }

  static async triggerEmail(payload) {
    return await NotificationProducer.publish(payload, ['email']);
  }

  static async triggerPush(payload) {
    return await NotificationProducer.publish(payload, ['push']);
  }

  // =========================
  // LOGS / AUDIT
  // =========================

  static async getLogs(filters = {}) {
    const where = {};
    if (filters.status) where.status = filters.status;

    return await NotificationEvent.findAll({
      where,
      order: [['created_at', 'DESC']],
      limit: 100,
    });
  }

  static async getNotification(uuid) {
    return await NotificationEvent.findByPk(uuid, {
      include: ['PushNotifications', 'SmsNotifications', 'EmailNotifications'],
    });
  }

  static async retryFailedNotification(uuid) {
    const event = await NotificationEvent.findByPk(uuid);
    if (!event) throw new Error('Event not found');

    throw new Error(
      'Specific retry mechanics are delegated to DLX exponential backoffs automatically. Manual retry API is read-only in strictly scheduled systems.',
    );
  }
}

module.exports = NotificationService;
