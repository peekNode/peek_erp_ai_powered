'use strict';

const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const {
  PERMISSION_GROUP_DEFINITIONS,
} = require('../../modules/rbac/constants/permission-groups.config');

const CSV_PATH =
  process.env.PERMISSIONS_CSV_PATH ||
  path.resolve(__dirname, '../../../../../scripts/ignore_scripts/permissions.csv');

function parsePermissionsCsv(csvContent) {
  const lines = csvContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length <= 1) return [];

  const entries = [];
  for (const line of lines.slice(1)) {
    const cols = line.split(',').map((v) => v.trim());
    const [name, layer, moduleName, resource, action, description] = cols;
    if (!name || !layer || !moduleName || !resource || !action) continue;

    entries.push({
      permission_code: name.toUpperCase(),
      module: moduleName.toLowerCase(),
      resource: resource.toLowerCase(),
      action: action.toLowerCase(),
      description: description || `${name} permission`,
    });
  }

  const dedup = new Map();
  for (const entry of entries) dedup.set(entry.permission_code, entry);
  return [...dedup.values()];
}

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    if (!fs.existsSync(CSV_PATH)) {
      throw new Error(`permissions.csv not found at ${CSV_PATH}`);
    }

    const csvEntries = parsePermissionsCsv(fs.readFileSync(CSV_PATH, 'utf8'));
    if (!csvEntries.length) {
      console.log('No permission entries found in CSV; skipping permission-group seed.');
      return;
    }

    const [[systemUser]] = await queryInterface.sequelize.query(
      `SELECT uuid FROM users WHERE email = 'system@internal.local' LIMIT 1`,
    );
    if (!systemUser) throw new Error('System user not found');

    const now = new Date();

    // Ensure permissions from CSV exist (no hardcoded UUIDs)
    for (const entry of csvEntries) {
      await queryInterface.sequelize.query(
        `
        INSERT INTO permissions
          (uuid, permission_code, module, resource, action, description, is_active, is_deleted, created_by, created_at, updated_at)
        VALUES
          (:uuid, :permission_code, :module, :resource, :action, :description, true, false, :created_by, :created_at, :updated_at)
        ON CONFLICT (permission_code)
        DO UPDATE SET
          module = EXCLUDED.module,
          resource = EXCLUDED.resource,
          action = EXCLUDED.action,
          description = EXCLUDED.description,
          is_active = true,
          is_deleted = false,
          updated_at = EXCLUDED.updated_at
        `,
        {
          replacements: {
            uuid: uuidv4(),
            permission_code: entry.permission_code,
            module: entry.module,
            resource: entry.resource,
            action: entry.action,
            description: entry.description,
            created_by: systemUser.uuid,
            created_at: now,
            updated_at: now,
          },
        },
      );
    }

    const [permissions] = await queryInterface.sequelize.query(
      `SELECT uuid, permission_code FROM permissions WHERE is_active = true AND is_deleted = false`,
    );

    const permissionCodeMap = Object.fromEntries(
      permissions.map((permission) => [permission.permission_code, permission.uuid]),
    );

    for (const groupConfig of PERMISSION_GROUP_DEFINITIONS) {
      await queryInterface.sequelize.query(
        `
        INSERT INTO permission_groups (uuid, name, description, created_at, updated_at)
        VALUES (:uuid, :name, :description, :created_at, :updated_at)
        ON CONFLICT (name)
        DO UPDATE SET
          description = EXCLUDED.description,
          updated_at = EXCLUDED.updated_at,
          deleted_at = NULL
        `,
        {
          replacements: {
            uuid: uuidv4(),
            name: groupConfig.name,
            description: groupConfig.description || null,
            created_at: now,
            updated_at: now,
          },
        },
      );
    }

    const [groups] = await queryInterface.sequelize.query(
      `SELECT uuid, name FROM permission_groups WHERE deleted_at IS NULL`,
    );

    const groupNameMap = Object.fromEntries(groups.map((group) => [group.name, group.uuid]));

    for (const groupConfig of PERMISSION_GROUP_DEFINITIONS) {
      const groupUuid = groupNameMap[groupConfig.name];
      if (!groupUuid) continue;

      const matchingCodes = Object.keys(permissionCodeMap).filter((code) =>
        (groupConfig.permissionPrefixes || []).some((prefix) => code.startsWith(prefix)),
      );

      for (const code of matchingCodes) {
        const permissionUuid = permissionCodeMap[code];
        await queryInterface.sequelize.query(
          `
          INSERT INTO group_permissions
            (uuid, group_uuid, permission_uuid, created_at, updated_at)
          VALUES
            (:uuid, :group_uuid, :permission_uuid, :created_at, :updated_at)
          ON CONFLICT (group_uuid, permission_uuid)
          DO UPDATE SET
            updated_at = EXCLUDED.updated_at,
            deleted_at = NULL
          `,
          {
            replacements: {
              uuid: uuidv4(),
              group_uuid: groupUuid,
              permission_uuid: permissionUuid,
              created_at: now,
              updated_at: now,
            },
          },
        );
      }
    }

    console.log(
      `Seeded ${PERMISSION_GROUP_DEFINITIONS.length} permission groups from CSV permissions`,
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DELETE FROM group_permissions WHERE group_uuid IN (SELECT uuid FROM permission_groups WHERE name = ANY(:names))`,
      { replacements: { names: PERMISSION_GROUP_DEFINITIONS.map((group) => group.name) } },
    );

    await queryInterface.sequelize.query(
      `DELETE FROM role_groups WHERE group_uuid IN (SELECT uuid FROM permission_groups WHERE name = ANY(:names))`,
      { replacements: { names: PERMISSION_GROUP_DEFINITIONS.map((group) => group.name) } },
    );

    await queryInterface.sequelize.query(`DELETE FROM permission_groups WHERE name = ANY(:names)`, {
      replacements: { names: PERMISSION_GROUP_DEFINITIONS.map((group) => group.name) },
    });
  },
};
