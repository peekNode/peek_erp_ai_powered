const { Setting, SettingsCategory } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

class DefinitionService {
  /**
   * Create a new setting definition.
   */
  static async createDefinition(dto, userUuid) {
    const {
      category_uuid,
      key,
      label,
      data_type,
      default_value,
      validation_rules,
      is_user_level,
      is_business_level,
      is_branch_level,
      is_secret,
      is_system,
    } = dto;

    // Check if category exists
    const category = await SettingsCategory.findByPk(category_uuid);
    if (!category) {
      throw ApiError.notFound('Category not found');
    }

    // Check if key already exists in this category
    const existing = await Setting.findOne({ where: { category_uuid, key } });
    if (existing) {
      throw ApiError.conflict(`Setting with key "${key}" already exists in this category`);
    }

    return await Setting.create(
      {
        category_uuid,
        key,
        label,
        data_type,
        default_value: default_value ? String(default_value) : null,
        validation_rules,
        is_user_level,
        is_business_level,
        is_branch_level,
        is_secret,
        is_system,
        created_by: userUuid,
      },
      { userId: userUuid },
    );
  }

  /**
   * List all setting definitions.
   * @param {object} filters - { category_uuid, level }
   */
  static async listDefinitions(filters = {}) {
    const where = {};
    if (filters.category_uuid) where.category_uuid = filters.category_uuid;

    // Level filters
    if (filters.level === 'user') where.is_user_level = true;
    if (filters.level === 'business') where.is_business_level = true;
    if (filters.level === 'branch') where.is_branch_level = true;
    if (filters.level === 'system') where.is_system = true;

    return await Setting.findAll({
      where,
      include: [{ association: 'category', attributes: ['name', 'uuid'] }],
      order: [['key', 'ASC']],
    });
  }

  /**
   * Get a single definition by UUID.
   */
  static async getDefinition(uuid) {
    const definition = await Setting.findByPk(uuid, {
      include: [{ association: 'category', attributes: ['name', 'uuid'] }],
    });
    if (!definition) {
      throw ApiError.notFound('Setting definition not found');
    }
    return definition;
  }

  /**
   * Get definition by key and category.
   */
  static async getDefinitionByKey(categoryUuid, key) {
    const definition = await Setting.findOne({
      where: { category_uuid: categoryUuid, key },
      include: [{ association: 'category', attributes: ['name', 'uuid'] }],
    });
    if (!definition) {
      throw ApiError.notFound('Setting definition not found');
    }
    return definition;
  }

  /**
   * Update definition.
   */
  static async updateDefinition(uuid, dto, userUuid) {
    const definition = await this.getDefinition(uuid);
    await definition.update(dto, { userId: userUuid });
    return definition;
  }

  /**
   * Delete definition (soft).
   */
  static async deleteDefinition(uuid, userUuid) {
    const definition = await this.getDefinition(uuid);
    await definition.destroy({ userId: userUuid });
    return { success: true };
  }
}

module.exports = DefinitionService;
