const EventDispatcherService = require('./eventDispatcher.service');
const { NotificationEvent } = require('../../../models');
const EmailService = require('./email.service');
const SmsService = require('./sms.service');
const PushService = require('./push.service');

jest.mock('../../../models', () => ({
  NotificationEvent: {
    create: jest.fn().mockImplementation((data) => {
      return Promise.resolve({
        ...data,
        uuid: 'mock-event-uuid',
        save: jest.fn().mockResolvedValue(true),
      });
    }),
  },
}));

jest.mock('./email.service', () => ({
  processEmail: jest.fn().mockResolvedValue({ id: 'email-123' }),
}));

jest.mock('./sms.service', () => ({
  processSms: jest.fn().mockResolvedValue({ id: 'sms-123' }),
}));

jest.mock('./push.service', () => ({
  processPush: jest.fn().mockResolvedValue({ id: 'push-123' }),
}));

describe('EventDispatcherService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates an event log and dispatches to email and push', async () => {
    const payload = { event_type: 'test_event', template_id: 'temp-123' };
    const channels = ['email', 'push'];
    const targets = { email_to: 'test@example.com', push_user_id: 'user-123' };

    const result = await EventDispatcherService.dispatch(payload, channels, targets);

    expect(NotificationEvent.create).toHaveBeenCalled();
    expect(EmailService.processEmail).toHaveBeenCalled();
    expect(PushService.processPush).toHaveBeenCalled();
    expect(SmsService.processSms).not.toHaveBeenCalled();

    expect(result.event_uuid).toBe('mock-event-uuid');
    expect(result.email).toEqual({ id: 'email-123' });
    expect(result.push).toEqual({ id: 'push-123' });
  });

  it('bypasses channels without required targets gracefully', async () => {
    const payload = { template_id: 'temp-123' };
    const channels = ['email', 'sms'];
    const targets = {}; // Missing email_to and phone_number

    const result = await EventDispatcherService.dispatch(payload, channels, targets);

    expect(EmailService.processEmail).not.toHaveBeenCalled();
    expect(SmsService.processSms).not.toHaveBeenCalled();
    expect(result.email).toBeNull();
    expect(result.sms).toBeNull();
  });
});
