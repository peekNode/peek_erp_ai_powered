const CategoryService = require('../../services/category.service');
const { SettingsCategory } = require('../../../../models');
const ApiError = require('../../../../utils/ApiError');

jest.mock('../../../../models', () => ({
  SettingsCategory: {
    findOne: jest.fn(),
    create: jest.fn(),
    findAll: jest.fn(),
    findByPk: jest.fn(),
  },
  Setting: {
    findAll: jest.fn(),
  },
}));

describe('CategoryService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createCategory', () => {
    const dto = { name: 'Test Category', description: 'Test Description' };
    const userUuid = 'user-uuid';

    it('should create a category successfully', async () => {
      SettingsCategory.findOne.mockResolvedValue(null);
      SettingsCategory.create.mockResolvedValue({ uuid: 'cat-uuid', ...dto });

      const result = await CategoryService.createCategory(dto, userUuid);

      expect(SettingsCategory.findOne).toHaveBeenCalledWith({ where: { name: dto.name } });
      expect(SettingsCategory.create).toHaveBeenCalledWith(
        { ...dto, created_by: userUuid },
        { userId: userUuid },
      );
      expect(result.uuid).toBe('cat-uuid');
    });

    it('should throw conflict error if category already exists', async () => {
      SettingsCategory.findOne.mockResolvedValue({ id: 1 });

      await expect(CategoryService.createCategory(dto, userUuid)).rejects.toThrow(ApiError);
      try {
        await CategoryService.createCategory(dto, userUuid);
      } catch (err) {
        expect(err.statusCode).toBe(409);
        expect(err.message).toContain('already exists');
      }
    });
  });

  describe('listCategories', () => {
    it('should return all categories ordered by name', async () => {
      const mockCategories = [{ name: 'A' }, { name: 'B' }];
      SettingsCategory.findAll.mockResolvedValue(mockCategories);

      const result = await CategoryService.listCategories();

      expect(SettingsCategory.findAll).toHaveBeenCalledWith({ order: [['name', 'ASC']] });
      expect(result).toEqual(mockCategories);
    });
  });

  describe('getCategory', () => {
    it('should return category when found', async () => {
      const mockCategory = { uuid: 'uuid', name: 'Test' };
      SettingsCategory.findByPk.mockResolvedValue(mockCategory);

      const result = await CategoryService.getCategory('uuid');

      expect(SettingsCategory.findByPk).toHaveBeenCalledWith('uuid');
      expect(result).toEqual(mockCategory);
    });

    it('should throw not found error when category not found', async () => {
      SettingsCategory.findByPk.mockResolvedValue(null);

      await expect(CategoryService.getCategory('uuid')).rejects.toThrow(ApiError);
    });
  });

  describe('updateCategory', () => {
    it('should update category when found', async () => {
      const mockCategory = { uuid: 'uuid', update: jest.fn() };
      SettingsCategory.findByPk.mockResolvedValue(mockCategory);

      await CategoryService.updateCategory('uuid', { name: 'New' }, 'user-uuid');

      expect(mockCategory.update).toHaveBeenCalledWith({ name: 'New' }, { userId: 'user-uuid' });
    });
  });

  describe('deleteCategory', () => {
    const { Setting } = require('../../../../models');

    it('should soft delete category when found', async () => {
      const mockCategory = { uuid: 'uuid', destroy: jest.fn() };
      SettingsCategory.findByPk.mockResolvedValue(mockCategory);
      Setting.findAll.mockResolvedValue([]);

      const result = await CategoryService.deleteCategory('uuid', 'user-uuid');

      expect(Setting.findAll).toHaveBeenCalledWith({ where: { category_uuid: 'uuid' } });
      expect(mockCategory.destroy).toHaveBeenCalledWith({ userId: 'user-uuid' });
      expect(result.success).toBe(true);
    });
  });
});
