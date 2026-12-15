const SmsService = require('./sms.service');
const { SmsNotification } = require('../../../models');
const TemplateService = require('./template.service');

jest.mock('../../../models', () => ({
  SmsNotification: {
    create: jest.fn().mockImplementation((data) => ({
      ...data,
      save: jest.fn().mockResolvedValue(true),
      attempt_count: 0,
    })),
  },
}));

jest.mock('./template.service', () => ({
  compileTemplate: jest.fn().mockResolvedValue({ body: 'Mock SMS body' }),
}));

describe('SmsService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('processSms', () => {
    it('returns null if phone number is missing', async () => {
      const result = await SmsService.processSms({}, 't-1', null);
      expect(result).toBeNull();
    });

    it('compiles template and creates an SMS record', async () => {
      const event = { notification_id: 'n-123', uuid: 'e-123', actor_id: 'u-1', context: {} };
      const result = await SmsService.processSms(event, 't-1', '+123456789');

      expect(TemplateService.compileTemplate).toHaveBeenCalled();
      expect(SmsNotification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          phone_number: '+123456789',
          status: 'pending',
        }),
      );
      expect(result.status).toBe('sent');
    });
  });
});
