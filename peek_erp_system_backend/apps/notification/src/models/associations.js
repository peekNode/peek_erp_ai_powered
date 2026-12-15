const NotificationEvent = require('./notificationEvent.model');
const NotificationTemplate = require('./notificationTemplate.model'); // Re-using standard template existing prior
const PushNotification = require('./pushNotification.model');
const SmsNotification = require('./smsNotification.model');
const EmailNotification = require('./emailNotification.model');

// NotificationEvent <-> NotificationTemplate
NotificationEvent.belongsTo(NotificationTemplate, { foreignKey: 'template_id', as: 'Template' });
NotificationTemplate.hasMany(NotificationEvent, { foreignKey: 'template_id', as: 'Events' });

// PushNotification <-> NotificationEvent
PushNotification.belongsTo(NotificationEvent, { foreignKey: 'event_id', as: 'Event' });
NotificationEvent.hasMany(PushNotification, { foreignKey: 'event_id', as: 'PushNotifications' });

// SmsNotification <-> NotificationEvent
SmsNotification.belongsTo(NotificationEvent, { foreignKey: 'event_id', as: 'Event' });
NotificationEvent.hasMany(SmsNotification, { foreignKey: 'event_id', as: 'SmsNotifications' });

// EmailNotification <-> NotificationEvent
EmailNotification.belongsTo(NotificationEvent, { foreignKey: 'event_id', as: 'Event' });
NotificationEvent.hasMany(EmailNotification, { foreignKey: 'event_id', as: 'EmailNotifications' });

module.exports = {
  NotificationEvent,
  NotificationTemplate,
  PushNotification,
  SmsNotification,
  EmailNotification,
};
