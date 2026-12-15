const PushService = require('./push.service');
const { PushNotification } = require('../../../models');
const TemplateService = require('./template.service');
const { getIO } = require('../../../events/io');

jest.mock('../../../models', () => ({
  PushNotification: {
    create: jest.fn().mockImplementation((data) => ({
      ...data,
      uuid: 'push-uuid-123',
      save: jest.fn().mockResolvedValue(true),
      attempt_count: 0,
    })),
  },
}));

jest.mock('./template.service', () => ({
  compileTemplate: jest.fn().mockResolvedValue({ subject: 'Push Subject', body: 'Push Body' }),
}));

jest.mock('../../../events/io', () => ({
  getIO: jest.fn(),
}));

describe('PushService', () => {
  let mockIO;

  beforeEach(() => {
    jest.clearAllMocks();
    mockIO = {
      to: jest.fn().mockReturnThis(),
      emit: jest.fn(),
    };
    getIO.mockReturnValue(mockIO);
  });

  describe('processPush', () => {
    it('returns null if no targeting provided', async () => {
      const result = await PushService.processPush({}, 't-1', {});
      expect(result).toBeNull();
    });

    it('targets a specific user correctly', async () => {
      const event = { notification_id: 'n-123', uuid: 'e-123', context: { msg: 'hi' } };
      await PushService.processPush(event, 't-1', { user_id: 'user-789' });

      expect(mockIO.to).toHaveBeenCalledWith('user_user-789');
      expect(mockIO.emit).toHaveBeenCalledWith(
        'notification',
        expect.objectContaining({
          title: 'Push Subject',
          body: 'Push Body',
        }),
      );
    });

    it('targets a role correctly', async () => {
      const event = { notification_id: 'n-123', uuid: 'e-123', context: {} };
      await PushService.processPush(event, 't-1', { role_uuid: 'role-admin' });

      expect(mockIO.to).toHaveBeenCalledWith('role_role-admin');
      expect(mockIO.emit).toHaveBeenCalledWith('notification', expect.any(Object));
    });

    it('targets globally correctly', async () => {
      const event = { notification_id: 'n-123', uuid: 'e-123', context: {} };
      await PushService.processPush(event, 't-1', { is_global: true });

      expect(mockIO.to).toHaveBeenCalledWith('authenticated_users');
      expect(mockIO.emit).toHaveBeenCalledWith('notification', expect.any(Object));
    });
  });
});
