const DefinitionService = require('../../services/definition.service');
const { Setting, SettingsCategory } = require('../../../../models');
const ApiError = require('../../../../utils/ApiError');

jest.mock('../../../../models', () => ({
  Setting: {
    findOne: jest.fn(),
    create: jest.fn(),
    findAll: jest.fn(),
    findByPk: jest.fn(),
  },
  SettingsCategory: {
    findByPk: jest.fn(),
  },
}));

describe('DefinitionService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createDefinition', () => {
    const dto = {
      category_uuid: 'cat-uuid',
      key: 'THEME',
      label: 'Theme',
      data_type: 'string',
      default_value: 'dark',
      is_user_level: true,
    };
    const userUuid = 'user-uuid';

    it('should create definition successfully', async () => {
      SettingsCategory.findByPk.mockResolvedValue({ uuid: 'cat-uuid' });
      Setting.findOne.mockResolvedValue(null);
      Setting.create.mockResolvedValue({ uuid: 'def-uuid', ...dto });

      const result = await DefinitionService.createDefinition(dto, userUuid);

      expect(SettingsCategory.findByPk).toHaveBeenCalledWith('cat-uuid');
      expect(Setting.findOne).toHaveBeenCalledWith({
        where: { category_uuid: dto.category_uuid, key: dto.key },
      });
      expect(Setting.create).toHaveBeenCalledWith(
        { ...dto, created_by: userUuid },
        { userId: userUuid },
      );
      expect(result.uuid).toBe('def-uuid');
    });

    it('should throw not found error if category does not exist', async () => {
      SettingsCategory.findByPk.mockResolvedValue(null);

      await expect(DefinitionService.createDefinition(dto, userUuid)).rejects.toThrow(ApiError);
    });

    it('should throw conflict error if key already exists in the same category', async () => {
      SettingsCategory.findByPk.mockResolvedValue({ uuid: 'cat-uuid' });
      Setting.findOne.mockResolvedValue({ uuid: 'existing-uuid' });

      await expect(DefinitionService.createDefinition(dto, userUuid)).rejects.toThrow(ApiError);
    });
  });

  describe('listDefinitions', () => {
    it('should return definitions filtered by category', async () => {
      const mockDefinitions = [{ key: 'THEME' }];
      Setting.findAll.mockResolvedValue(mockDefinitions);

      const result = await DefinitionService.listDefinitions({ category_uuid: 'cat-uuid' });

      expect(Setting.findAll).toHaveBeenCalledWith({
        where: { category_uuid: 'cat-uuid' },
        include: [{ association: 'category', attributes: ['name', 'uuid'] }],
        order: [['key', 'ASC']],
      });
      expect(result).toEqual(mockDefinitions);
    });

    it('should filter by level flag (user)', async () => {
      await DefinitionService.listDefinitions({ level: 'user' });
      expect(Setting.findAll).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { is_user_level: true },
        }),
      );
    });
  });

  describe('deleteDefinition', () => {
    it('should soft delete definition when found', async () => {
      const mockSetting = { uuid: 'uuid', destroy: jest.fn() };
      Setting.findByPk.mockResolvedValue(mockSetting);

      await DefinitionService.deleteDefinition('uuid', 'user');

      expect(mockSetting.destroy).toHaveBeenCalledWith({ userId: 'user' });
    });
  });
});
