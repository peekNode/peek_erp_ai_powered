const { BusinessSetting, BranchSetting, UserSetting, Setting } = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const AuditService = require('./audit.service');

class ValueService {
  /**
   * Get the effective value of a setting based on precedence:
   * User > Branch > Business > Global Default.
   *
   * @param {string} key - Setting key
   * @param {string} categoryUuid - Category UUID
   * @param {object} context - { user_uuid, branch_uuid, business_uuid }
   */
  static async getEffectiveValue(categoryUuid, key, context = {}) {
    const { user_uuid, branch_uuid, business_uuid } = context;

    if (!categoryUuid || !key) {
      throw ApiError.badRequest('Query parameters "category_uuid" and "key" are required');
    }

    const definition = await Setting.findOne({
      where: { category_uuid: categoryUuid, key },
    });

    if (!definition) {
      throw ApiError.notFound(`Setting "${key}" not found in category "${categoryUuid}"`);
    }

    let effectiveValue = definition.default_value;

    // 1. Check Business level
    if (definition.is_business_level && business_uuid) {
      const businessValue = await BusinessSetting.findOne({
        where: { business_uuid, setting_uuid: definition.uuid },
      });
      if (businessValue) effectiveValue = businessValue.value;
    }

    // 2. Check Branch level
    if (definition.is_branch_level && branch_uuid) {
      const branchValue = await BranchSetting.findOne({
        where: { branch_uuid, setting_uuid: definition.uuid },
      });
      if (branchValue) effectiveValue = branchValue.value;
    }

    // 3. Check User level
    if (definition.is_user_level && user_uuid) {
      const userValue = await UserSetting.findOne({
        where: { user_uuid, setting_uuid: definition.uuid },
      });
      if (userValue) effectiveValue = userValue.value;
    }

    return {
      key,
      value: effectiveValue,
      definition: {
        uuid: definition.uuid,
        label: definition.label,
        data_type: definition.data_type,
        is_secret: definition.is_secret,
      },
    };
  }

  /**
   * Update a setting value at a specific level.
   *
   * @param {string} level - 'business', 'branch', or 'user'
   * @param {object} dto - { setting_uuid, value, target_uuid, business_uuid, branch_uuid }
   * @param {object} actorContext - Information about who is making the change
   */
  static async updateValue(level, dto, actorContext) {
    const { setting_uuid, value, target_uuid, business_uuid, branch_uuid } = dto;
    const { userUuid } = actorContext;

    const definition = await Setting.findByPk(setting_uuid);
    if (!definition) throw ApiError.notFound('Setting definition not found');

    let model, where, old_value, record;

    switch (level) {
      case 'business':
        if (!definition.is_business_level)
          throw ApiError.badRequest('Setting not available at business level');
        model = BusinessSetting;
        where = { business_uuid: target_uuid, setting_uuid };
        break;
      case 'branch':
        if (!definition.is_branch_level)
          throw ApiError.badRequest('Setting not available at branch level');
        model = BranchSetting;
        where = { branch_uuid: target_uuid, setting_uuid };
        break;
      case 'user':
        if (!definition.is_user_level)
          throw ApiError.badRequest('Setting not available at user level');
        model = UserSetting;
        where = { user_uuid: target_uuid, setting_uuid };
        break;
      default:
        throw ApiError.badRequest('Invalid level');
    }

    record = await model.findOne({ where });
    old_value = record ? record.value : definition.default_value;

    if (record) {
      await record.update({ value: String(value) }, { userId: userUuid });
    } else {
      const createData = {
        setting_uuid,
        value: String(value),
      };

      if (level === 'business') {
        createData.business_uuid = target_uuid;
        createData.updated_by = userUuid;
      }
      if (level === 'branch') {
        createData.branch_uuid = target_uuid;
        createData.business_uuid = business_uuid;
        createData.updated_by = userUuid;
      }
      if (level === 'user') {
        createData.user_uuid = target_uuid;
        createData.business_uuid = business_uuid;
        createData.branch_uuid = branch_uuid;
      }

      record = await model.create(createData, { userId: userUuid });
    }

    // Log the change
    await AuditService.logChange(
      {
        setting_uuid,
        business_uuid: level === 'business' ? target_uuid : business_uuid || null,
        branch_uuid: level === 'branch' ? target_uuid : branch_uuid || null,
        user_uuid: level === 'user' ? target_uuid : null,
        old_value,
        new_value: value,
      },
      userUuid,
    );

    return record;
  }

  /**
   * Get all effective settings for a context — single bulk query approach.
   * Replaces the old N+1 sequential query pattern with 4 parallel queries.
   */
  static async getAllEffectiveSettings(context) {
    const { category_uuid, user_uuid, branch_uuid, business_uuid } = context;

    const settings = await Setting.findAll({
      where: category_uuid ? { category_uuid } : {},
      order: [['key', 'ASC']],
    });

    if (!settings.length) return [];

    const settingUuids = settings.map((s) => s.uuid);

    // Fetch all overrides in parallel — one query per scope level
    const [bizOverrides, branchOverrides, userOverrides] = await Promise.all([
      business_uuid
        ? BusinessSetting.findAll({
            where: { business_uuid, setting_uuid: { [Op.in]: settingUuids } },
            attributes: ['setting_uuid', 'value'],
          })
        : Promise.resolve([]),
      branch_uuid
        ? BranchSetting.findAll({
            where: { branch_uuid, setting_uuid: { [Op.in]: settingUuids } },
            attributes: ['setting_uuid', 'value'],
          })
        : Promise.resolve([]),
      user_uuid
        ? UserSetting.findAll({
            where: { user_uuid, setting_uuid: { [Op.in]: settingUuids } },
            attributes: ['setting_uuid', 'value'],
          })
        : Promise.resolve([]),
    ]);

    // Build O(1) lookup maps
    const bizMap = Object.fromEntries(bizOverrides.map((o) => [o.setting_uuid, o.value]));
    const branchMap = Object.fromEntries(branchOverrides.map((o) => [o.setting_uuid, o.value]));
    const userMap = Object.fromEntries(userOverrides.map((o) => [o.setting_uuid, o.value]));

    // Apply precedence: User > Branch > Business > Global Default
    return settings.map((s) => {
      let value = s.default_value;

      if (s.is_business_level && business_uuid && bizMap[s.uuid] !== undefined) {
        value = bizMap[s.uuid];
      }
      if (s.is_branch_level && branch_uuid && branchMap[s.uuid] !== undefined) {
        value = branchMap[s.uuid];
      }
      if (s.is_user_level && user_uuid && userMap[s.uuid] !== undefined) {
        value = userMap[s.uuid];
      }

      return {
        key: s.key,
        value,
        definition: {
          uuid: s.uuid,
          label: s.label,
          data_type: s.data_type,
          is_secret: s.is_secret,
          category_uuid: s.category_uuid,
        },
      };
    });
  }
}

module.exports = ValueService;
