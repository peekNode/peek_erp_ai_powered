const EmailService = require('./email.service');
const { EmailNotification } = require('../../../models');
const TemplateService = require('./template.service');

jest.mock('../../../models', () => ({
  EmailNotification: {
    create: jest.fn().mockImplementation((data) => ({
      ...data,
      save: jest.fn().mockResolvedValue(true),
      attempt_count: 0,
    })),
  },
}));

jest.mock('./template.service', () => ({
  compileTemplate: jest
    .fn()
    .mockResolvedValue({ subject: 'Test Subject', body: 'Mock Email body' }),
}));

describe('EmailService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('processEmail', () => {
    it('returns null if recipient email is missing', async () => {
      const result = await EmailService.processEmail({}, 't-1', null);
      expect(result).toBeNull();
    });

    it('compiles template and creates an email record', async () => {
      const event = { notification_id: 'n-123', uuid: 'e-123', actor_id: 'u-1', context: {} };
      const result = await EmailService.processEmail(event, 't-1', 'test@example.com');

      expect(TemplateService.compileTemplate).toHaveBeenCalled();
      expect(EmailNotification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          to_email: 'test@example.com',
          subject: 'Test Subject',
          status: 'pending',
        }),
      );
      expect(result.status).toBe('sent');
    });
  });
});
