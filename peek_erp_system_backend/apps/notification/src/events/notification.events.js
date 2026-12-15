const EventEmitter = require('events');
const notificationEvent = new EventEmitter();

// Lazy loads to prevent circular dependency
let SmsService;
let EmailService;
let PushService;

notificationEvent.on('notification.created', async (notification) => {
  console.log(`[Event] notification.created triggered for: ${notification.uuid}`);

  if (!SmsService) SmsService = require('../services/sms.service');
  if (!EmailService) EmailService = require('../services/email.service');
  if (!PushService) PushService = require('../services/push.service');

  const dispatchPromises = [];

  if (notification.channels.includes('sms')) {
    dispatchPromises.push(SmsService.send(notification));
  }

  if (notification.channels.includes('email')) {
    dispatchPromises.push(EmailService.send(notification));
  }

  if (notification.channels.includes('push')) {
    dispatchPromises.push(PushService.send(notification));
  }

  try {
    // Parallel processing using Promise.allSettled so one failure doesn't block others
    await Promise.allSettled(dispatchPromises);

    // Evaluate if overall notification should be marked as partial, sent or failed based on results
    // (This evaluation can happen inside the services as well, updating the NotificationLog)

    console.log(`[Event] Dispatch processed for ${notification.uuid}`);
  } catch (error) {
    console.error(`[Event] Unexpected error in processing: ${error.message}`);
  }
});

module.exports = notificationEvent;
