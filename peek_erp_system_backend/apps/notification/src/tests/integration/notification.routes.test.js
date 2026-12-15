const request = require('supertest');

// Standard mocks
jest.mock('../../services/notification.service', () => ({
  getUserNotifications: jest.fn(),
  processAndSend: jest.fn(),
  markAllAsRead: jest.fn(),
  markAsRead: jest.fn(),
  getEventById: jest.fn(),
}));

const NotificationService = require('../../services/notification.service');

// Mock messaging just in case the real service leaks
jest.mock('../../messaging/producers/notification.producer');

// We REQUIRE THE APP HERE
const app = require('../../app');

describe('Notification Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const TEST_SECRET = 'peek-erp-test-secret-2025';

  describe('GET /api/v1/notifications/my', () => {
    it('should return 200 and user notifications', async () => {
      const mockNotifications = [{ uuid: '1', title: 'Hello' }];
      NotificationService.getUserNotifications.mockResolvedValue(mockNotifications);

      const response = await request(app)
        .get('/api/v1/notifications/my')
        .set('x-gateway-secret', TEST_SECRET);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockNotifications);
      expect(NotificationService.getUserNotifications).toHaveBeenCalledWith('system');
    });
  });

  describe('POST /api/v1/notifications/send', () => {
    it('should return 202 when notification is accepted', async () => {
      const payload = { title: 'Test', message: 'Msg', target: { user_uuid: '123' } };
      NotificationService.processAndSend.mockResolvedValue({ uuid: 'evt-123' });

      const response = await request(app)
        .post('/api/v1/notifications/send')
        .set('x-gateway-secret', TEST_SECRET)
        .send(payload);

      expect(response.status).toBe(202);
      expect(response.body.message).toBe('Notification accepted and dispatched for processing');
    });
  });

  describe('PATCH /api/v1/notifications/read-all', () => {
    it('should return 200 when all notifications are marked as read', async () => {
      NotificationService.markAllAsRead.mockResolvedValue({ updatedCount: 5 });

      const response = await request(app)
        .patch('/api/v1/notifications/read-all')
        .set('x-gateway-secret', TEST_SECRET);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('PATCH /api/v1/notifications/:id/read', () => {
    it('should return 200 when marking a notification as read', async () => {
      NotificationService.markAsRead.mockResolvedValue({ success: true });

      const response = await request(app)
        .patch('/api/v1/notifications/1/read')
        .set('x-gateway-secret', TEST_SECRET);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('GET /api/v1/notifications/events/:id', () => {
    it('should return 200 and event details for admins', async () => {
      const mockEvent = { uuid: 'evt-1', event_type: 'test' };
      NotificationService.getEventById.mockResolvedValue(mockEvent);

      const response = await request(app)
        .get('/api/v1/notifications/events/evt-1')
        .set('x-gateway-secret', TEST_SECRET);

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual(mockEvent);
    });
  });
});
