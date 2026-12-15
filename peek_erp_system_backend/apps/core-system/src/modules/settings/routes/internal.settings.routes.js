/**
 * Internal Settings Routes
 *
 * Gateway-secret-authenticated ONLY — no JWT required.
 * Used by core-business to fetch settings definitions + business overrides
 * without going through the full RBAC JWT pipeline.
 */

const express = require('express');
const router = express.Router();
const { Setting, SettingsCategory, BusinessSetting, UserSetting } = require('../../../models');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const ValueService = require('../services/value.service');
const { Op } = require('sequelize');

/**
 * GET /cs/internal/settings
 *
 * Returns all settings definitions with their default values.
 * Optionally accepts ?business_uuid=<uuid> to merge business-level overrides, and
 * &user_uuid=<uuid> to merge that user's own values on top.
 *
 * Response shape:
 * {
 *   data: {
 *     categories: [...],
 *     settings: {
 *       "<category_name>.<key>": {
 *         uuid, key, category, label, data_type, default_value,
 *         value,   ← effective value (business override OR default)
 *         is_business_level, is_branch_level, is_user_level, is_system
 *       },
 *       ...
 *     }
 *   }
 * }
 */
router.get('/', async (req, res, next) => {
  try {
    const businessUuid = req.query.business_uuid || null;

    // 1. Load all definitions with their category name
    const definitions = await Setting.findAll({
      include: [{ association: 'category', attributes: ['uuid', 'name', 'description'] }],
      where: { deleted_at: null },
      order: [['key', 'ASC']],
    });

    // 2. If a business is specified, load their overrides in one query
    let overridesMap = {};
    if (businessUuid) {
      const overrides = await BusinessSetting.findAll({
        where: {
          business_uuid: businessUuid,
          deleted_at: { [Op.is]: null },
        },
      });
      for (const o of overrides) {
        overridesMap[o.setting_uuid] = o.value;
      }
    }

    if (req.query.user_uuid) {
      const userLevel = new Set(definitions.filter((d) => d.is_user_level).map((d) => d.uuid));
      const own = await UserSetting.findAll({ where: { user_uuid: req.query.user_uuid } });
      for (const o of own) if (userLevel.has(o.setting_uuid)) overridesMap[o.setting_uuid] = o.value;
    }

    // 3. Build a flat map keyed as "CategoryName.key"
    const settingsMap = {};
    const categories = [];
    const seenCats = new Set();

    for (const def of definitions) {
      const catName = def.category?.name || 'Unknown';
      const flatKey = `${catName}.${def.key}`;

      if (!seenCats.has(catName) && def.category) {
        categories.push({
          uuid: def.category.uuid,
          name: catName,
          description: def.category.description,
        });
        seenCats.add(catName);
      }

      settingsMap[flatKey] = {
        uuid: def.uuid,
        key: def.key,
        category: catName,
        category_uuid: def.category_uuid,
        label: def.label,
        data_type: def.data_type,
        default_value: def.default_value,
        validation_rules: def.validation_rules,
        value: overridesMap[def.uuid] !== undefined ? overridesMap[def.uuid] : def.default_value,
        is_business_level: def.is_business_level,
        is_branch_level: def.is_branch_level,
        is_user_level: def.is_user_level,
        is_system: def.is_system,
        is_secret: def.is_secret,
      };
    }

    return res.json(ApiResponse.success({ categories, settings: settingsMap }));
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /cs/internal/settings/user   { user_uuid, business_uuid, values: { key: value } }
 *
 * A person's own AI Assistant preferences (answer language and length). Only that category:
 * anyone allowed to use the assistant may set these, also without access to Settings.
 */
router.patch('/user', async (req, res, next) => {
  try {
    const { user_uuid: userUuid, business_uuid: businessUuid, values = {} } = req.body || {};
    const definitions = await Setting.findAll({
      include: [{ association: 'category', attributes: ['name'], where: { name: 'AI Assistant' } }],
      where: { key: Object.keys(values), is_user_level: true, deleted_at: null },
    });
    for (const def of definitions) {
      const options = def.validation_rules?.options;
      const value = String(values[def.key]);
      if (options && !options.includes(value)) throw ApiError.badRequest(`Invalid value for ${def.key}`);
      await ValueService.updateValue(
        'user',
        { setting_uuid: def.uuid, value, target_uuid: userUuid, business_uuid: businessUuid },
        { userUuid },
      );
    }
    return res.json(ApiResponse.success({ updated: definitions.map((d) => d.key) }));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
