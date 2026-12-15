const { NotificationEvent } = require('../../../models');
const EmailService = require('./email.service');
const SmsService = require('./sms.service');
const PushService = require('./push.service');
const crypto = require('crypto');

class EventDispatcherService {
  /**
   * Dispatches an event to the selected communication channels.
   *
   * @param {Object} payload Metadata for the event
   * @param {Array} channels Array of strings: ['email', 'sms', 'push']
   * @param {Object} targets { email_to, phone_number, push_user_id, push_role_uuid }
   */
  static async dispatch(payload, channels = [], targets = {}) {
    // 1. Log the incoming event
    const event = await NotificationEvent.create({
      uuid: crypto.randomUUID(),
      notification_id: `evt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      event_type: payload.event_type || 'generic_event',
      actor_id: payload.actor_id || null,
      actor_type: payload.actor_type || 'system',
      context: payload.context || {},
      template_id: payload.template_id || null,
    });

    const results = {
      event_uuid: event.uuid,
      email: null,
      sms: null,
      push: null,
    };

    // 2. Dispatch to requested channels
    try {
      if (channels.includes('email') && targets.email_to && event.template_id) {
        results.email = await EmailService.processEmail(event, event.template_id, targets.email_to);
      }

      if (channels.includes('sms') && targets.phone_number && event.template_id) {
        results.sms = await SmsService.processSms(event, event.template_id, targets.phone_number);
      }

      if (channels.includes('push') && event.template_id) {
        results.push = await PushService.processPush(event, event.template_id, {
          user_id: targets.push_user_id,
          role_uuid: targets.push_role_uuid,
          is_global: targets.is_global_push,
        });
      }

      // 3. Mark event as processed
      event.processed_at = new Date();
      await event.save();

      return results;
    } catch (error) {
      console.error('[EventDispatcher] Failed to dispatch completely:', error);
      throw error;
    }
  }
}

module.exports = EventDispatcherService;
