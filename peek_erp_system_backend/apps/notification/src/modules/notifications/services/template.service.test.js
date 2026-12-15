const TemplateService = require('./template.service');
const { NotificationTemplate } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

jest.mock('../../../models', () => ({
  NotificationTemplate: {
    findByPk: jest.fn(),
  },
}));

describe('TemplateService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('compileTemplate', () => {
    it('throws 404 if template not found', async () => {
      NotificationTemplate.findByPk.mockResolvedValue(null);
      await expect(TemplateService.compileTemplate('t-123')).rejects.toThrow(ApiError);
    });

    it('compiles templates with Handlebars context correctly', async () => {
      const mockTmp = {
        subject_template: 'Hello {{name}}',
        body_template: 'Welcome to {{brand}}',
      };
      NotificationTemplate.findByPk.mockResolvedValue(mockTmp);

      const result = await TemplateService.compileTemplate('t-123', {
        name: 'Kisho',
        brand: 'PeekERP',
      });

      expect(result.subject).toBe('Hello Kisho');
      expect(result.body).toBe('Welcome to PeekERP');
    });

    it('handles templates missing a subject component gracefully', async () => {
      const mockTmp = {
        subject_template: null,
        body_template: 'Body only',
      };
      NotificationTemplate.findByPk.mockResolvedValue(mockTmp);

      const result = await TemplateService.compileTemplate('t-123');
      expect(result.subject).toBeNull();
      expect(result.body).toBe('Body only');
    });
  });

  describe('compileRaw', () => {
    it('returns compiled string purely from raw input', () => {
      const raw = 'The price is {{price}}';
      const result = TemplateService.compileRaw(raw, { price: '$100' });
      expect(result).toBe('The price is $100');
    });

    it('returns null if input is empty', () => {
      expect(TemplateService.compileRaw(null)).toBeNull();
    });
  });
});
