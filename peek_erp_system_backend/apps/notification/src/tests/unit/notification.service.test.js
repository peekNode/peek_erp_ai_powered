const NotificationService = require('../../services/notification.service');
const NotificationProducer = require('../../messaging/producers/notification.producer');
const { PushNotification, NotificationEvent } = require('../../models');

// Tell Jest to use the mocks
jest.mock('../../models');
jest.mock('../../messaging/producers/notification.producer');

describe('NotificationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('processAndSend', () => {
    it('should call NotificationProducer.publish with correct payload', async () => {
      const payload = {
        title: 'Test Title',
        message: 'Test Message',
        channels: ['push'],
        target: { user_uuid: 'user-123' },
        meta: { push_event: 'custom_event' },
      };
      const user = { uuid: 'actor-123' };

      await NotificationService.processAndSend(payload, user);

      expect(NotificationProducer.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Test Title',
          message: 'Test Message',
          event_type: 'custom_event',
        }),
        ['push'],
        user,
      );
    });
  });

  describe('getUserNotifications', () => {
    it('should find all push notifications for a specific user', async () => {
      const userId = 'user-123';
      await NotificationService.getUserNotifications(userId);

      expect(PushNotification.findAll).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { user_id: userId },
        }),
      );
    });
  });

  describe('markAsRead', () => {
    it('should update the notification status to read', async () => {
      const uuid = 'notif-123';
      const userId = 'user-123';

      PushNotification.update.mockResolvedValue([1]);

      const result = await NotificationService.markAsRead(uuid, userId);

      expect(PushNotification.update).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'read' }),
        expect.objectContaining({ where: { uuid, user_id: userId } }),
      );
      expect(result.success).toBe(true);
    });

    it('should throw error if notification not found or already read', async () => {
      PushNotification.update.mockResolvedValue([0]);

      await expect(NotificationService.markAsRead('invalid', 'user')).rejects.toThrow(
        'Notification not found or already read',
      );
    });
  });

  describe('createEvent', () => {
    it('should create a new notification event record', async () => {
      const payload = {
        event_type: 'test_event',
        context: { data: 'value' },
      };
      const user = { uuid: 'admin-123' };

      await NotificationService.createEvent(payload, user);

      expect(NotificationEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          event_type: 'test_event',
          actor_id: 'admin-123',
        }),
      );
    });
  });
});
