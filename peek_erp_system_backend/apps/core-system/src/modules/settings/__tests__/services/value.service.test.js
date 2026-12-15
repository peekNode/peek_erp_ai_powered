const ValueService = require('../../services/value.service');
const { Setting, BusinessSetting, BranchSetting, UserSetting } = require('../../../../models');
const AuditService = require('../../services/audit.service');
const ApiError = require('../../../../utils/ApiError');

jest.mock('../../../../models', () => ({
  Setting: {
    findOne: jest.fn(),
    findByPk: jest.fn(),
  },
  BusinessSetting: {
    findOne: jest.fn(),
    create: jest.fn(),
  },
  BranchSetting: {
    findOne: jest.fn(),
    create: jest.fn(),
  },
  UserSetting: {
    findOne: jest.fn(),
    create: jest.fn(),
  },
}));

jest.mock('../../services/audit.service', () => ({
  logChange: jest.fn(),
}));

describe('ValueService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getEffectiveValue', () => {
    const categoryUuid = 'cat-uuid';
    const key = 'THEME';
    const definition = {
      uuid: 'def-uuid',
      category_uuid: categoryUuid,
      key: key,
      default_value: 'light',
      is_business_level: true,
      is_branch_level: true,
      is_user_level: true,
      label: 'Theme',
      data_type: 'string',
      is_secret: false,
    };

    it('should return default value when no overrides exist', async () => {
      Setting.findOne.mockResolvedValue(definition);
      BusinessSetting.findOne.mockResolvedValue(null);
      BranchSetting.findOne.mockResolvedValue(null);
      UserSetting.findOne.mockResolvedValue(null);

      const result = await ValueService.getEffectiveValue(categoryUuid, key, {
        business_uuid: 'biz',
        branch_uuid: 'brn',
        user_uuid: 'usr',
      });

      expect(result.value).toBe('light');
    });

    it('should return business value if business override exists and no higher overrides exist', async () => {
      Setting.findOne.mockResolvedValue(definition);
      BusinessSetting.findOne.mockResolvedValue({ value: 'business-dark' });
      BranchSetting.findOne.mockResolvedValue(null);
      UserSetting.findOne.mockResolvedValue(null);

      const result = await ValueService.getEffectiveValue(categoryUuid, key, {
        business_uuid: 'biz',
        branch_uuid: 'brn',
        user_uuid: 'usr',
      });

      expect(result.value).toBe('business-dark');
    });

    it('should return branch value if branch override exists and no user override exists', async () => {
      Setting.findOne.mockResolvedValue(definition);
      BusinessSetting.findOne.mockResolvedValue({ value: 'business-dark' });
      BranchSetting.findOne.mockResolvedValue({ value: 'branch-blue' });
      UserSetting.findOne.mockResolvedValue(null);

      const result = await ValueService.getEffectiveValue(categoryUuid, key, {
        business_uuid: 'biz',
        branch_uuid: 'brn',
        user_uuid: 'usr',
      });

      expect(result.value).toBe('branch-blue');
    });

    it('should return user value if all overrides exist (User > Branch > Business > Default)', async () => {
      Setting.findOne.mockResolvedValue(definition);
      BusinessSetting.findOne.mockResolvedValue({ value: 'business-dark' });
      BranchSetting.findOne.mockResolvedValue({ value: 'branch-blue' });
      UserSetting.findOne.mockResolvedValue({ value: 'user-sepia' });

      const result = await ValueService.getEffectiveValue(categoryUuid, key, {
        business_uuid: 'biz',
        branch_uuid: 'brn',
        user_uuid: 'usr',
      });

      expect(result.value).toBe('user-sepia');
    });

    it('should throw error if setting definition is not found', async () => {
      Setting.findOne.mockResolvedValue(null);

      await expect(ValueService.getEffectiveValue(categoryUuid, key, {})).rejects.toThrow(ApiError);
    });
  });

  describe('updateValue', () => {
    const actorContext = {
      userUuid: 'changer-uuid',
      ipAddress: '127.0.0.1',
      userAgent: 'Jest',
    };

    it('should create a business override when none exists', async () => {
      const definition = { uuid: 'def-uuid', is_business_level: true, default_value: 'light' };
      Setting.findByPk.mockResolvedValue(definition);
      BusinessSetting.findOne.mockResolvedValue(null);
      BusinessSetting.create.mockResolvedValue({ value: 'dark' });

      await ValueService.updateValue(
        'business',
        {
          setting_uuid: 'def-uuid',
          value: 'dark',
          target_uuid: 'biz-uuid',
        },
        actorContext,
      );

      expect(BusinessSetting.create).toHaveBeenCalledWith(
        expect.objectContaining({
          value: 'dark',
          business_uuid: 'biz-uuid',
          updated_by: 'changer-uuid',
        }),
        { userId: 'changer-uuid' },
      );
      expect(AuditService.logChange).toHaveBeenCalledTimes(1);
    });

    it('should throw error when updating level not allowed by definition', async () => {
      const definition = { uuid: 'def-uuid', is_business_level: false };
      Setting.findByPk.mockResolvedValue(definition);

      await expect(
        ValueService.updateValue(
          'business',
          {
            setting_uuid: 'def-uuid',
            value: 'dark',
            target_uuid: 'biz-uuid',
          },
          actorContext,
        ),
      ).rejects.toThrow(ApiError);
    });
  });
});
