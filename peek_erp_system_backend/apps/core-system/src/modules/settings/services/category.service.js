const { SettingsCategory, Setting } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

class CategoryService {
  /**
   * Create a new settings category.
   * @param {object} dto - { name, description }
   * @param {string} userUuid - Creator UUID
   */
  static async createCategory(dto, userUuid) {
    const { name, description } = dto;

    const existing = await SettingsCategory.findOne({ where: { name } });
    if (existing) {
      throw ApiError.conflict(`Category "${name}" already exists`);
    }

    return await SettingsCategory.create(
      {
        name,
        description,
        created_by: userUuid,
      },
      { userId: userUuid },
    );
  }

  /**
   * List all setting categories.
   */
  static async listCategories() {
    return await SettingsCategory.findAll({
      order: [['name', 'ASC']],
    });
  }

  /**
   * Get a single category by UUID.
   */
  static async getCategory(uuid) {
    const category = await SettingsCategory.findByPk(uuid);
    if (!category) {
      throw ApiError.notFound('Category not found');
    }
    return category;
  }

  /**
   * Update category.
   */
  static async updateCategory(uuid, dto, userUuid) {
    const category = await this.getCategory(uuid);
    await category.update(dto, { userId: userUuid });
    return category;
  }

  /**
   * Delete category (soft). Removes all setting definitions in the category first
   * so FK / uniqueness constraints stay consistent.
   */
  static async deleteCategory(uuid, userUuid) {
    const category = await this.getCategory(uuid);
    const definitions = await Setting.findAll({ where: { category_uuid: uuid } });
    for (const def of definitions) {
      await def.destroy({ userId: userUuid });
    }
    await category.destroy({ userId: userUuid });
    return { success: true };
  }
}

module.exports = CategoryService;
