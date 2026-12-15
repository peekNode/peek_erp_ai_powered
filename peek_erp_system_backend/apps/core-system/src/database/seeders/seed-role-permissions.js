'use strict';

/**
 * Assigns permissions to built-in roles based on capability matrix.
 *
 * Depends on: seed-default-roles and seed-default-permissions
 *
 * Capability matrix:
 *   system         → ALL permissions
 *   super_admin    → ALL except none (manages everything below system)
 *   admin          → user/role/permission management (no create system/super_admin)
 *   owner          → user.read, role.create/read, user_role.assign/revoke/read, permission.read/assign/revoke
 *   branch_manager → user.read, role.create/read (custom only), user_role.read, permission.read
 */

const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const DEFAULT_LAYER = 'BACKEND';

// Built-in role permissions come from the shared role model (see role-matrix.js).
const { codesForRoleType } = require("../../modules/rbac/constants/role-matrix");

function loadPermissionRowsFromCsv() {
  const csvPath =
    process.env.PERMISSIONS_CSV_PATH ||
    path.resolve(__dirname, '../../../../../scripts/ignore_scripts/permissions.csv');

  if (!fs.existsSync(csvPath)) {
    throw new Error(`permissions.csv not found at ${csvPath}`);
  }

  const lines = fs
    .readFileSync(csvPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    throw new Error(`permissions.csv is empty at ${csvPath}`);
  }

  const rowsByCode = new Map();

  // skip header
  for (const line of lines.slice(1)) {
    const cols = line.split(',');
    const name = (cols[0] || '').trim();
    const layer = (cols[1] || '').trim();
    const moduleName = (cols[2] || '').trim();
    const resource = (cols[3] || '').trim();
    const action = (cols[4] || '').trim();

    let code = name.toUpperCase();

    // Fallback for malformed code values in CSV
    if (code.split(':').length !== 4 && layer && moduleName && resource && action) {
      code = `${layer}:${moduleName}:${resource}:${action}`.toUpperCase();
    }

    if (code && code.split(':').length === 4) {
      const codeParts = code.split(':');
      const normalizedLayer = (layer || codeParts[0] || DEFAULT_LAYER).toUpperCase();
      const mod = (moduleName || codeParts[1]).toLowerCase();
      const res = (resource || codeParts[2]).toLowerCase();
      const act = (action || codeParts[3]).toLowerCase();
      const description = (cols[5] || '').trim() || `${code} permission`;

      rowsByCode.set(code, {
        permission_code: code,
        layer: normalizedLayer,
        module: mod,
        resource: res,
        action: act,
        description,
      });
    }
  }

  return [...rowsByCode.values()];
}

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const csvPermissionRows = loadPermissionRowsFromCsv();

    const [[systemUser]] = await queryInterface.sequelize.query(
      `SELECT uuid FROM users WHERE email = 'system@internal.local' LIMIT 1`,
    );
    if (!systemUser) throw new Error('System user not found');
    const systemUserUuid = systemUser.uuid;

    // Load all roles
    const [roles] = await queryInterface.sequelize.query(
      `SELECT uuid, role_type FROM roles WHERE role_type IN ('system','super_admin','admin','owner','branch_manager')`,
    );
    const roleMap = Object.fromEntries(roles.map((r) => [r.role_type, r.uuid]));

    // Load all permissions
    const [permissions] = await queryInterface.sequelize.query(
      `SELECT uuid, permission_code FROM permissions`,
    );

    const existingPermCodes = new Set(permissions.map((p) => p.permission_code));
    const missingPermissionRows = csvPermissionRows
      .filter((row) => !existingPermCodes.has(row.permission_code))
      .map((row) => ({
        uuid: uuidv4(),
        ...row,
        is_active: true,
        is_deleted: false,
        created_by: systemUserUuid,
        created_at: now,
        updated_at: now,
      }));

    if (missingPermissionRows.length > 0) {
      await queryInterface.bulkInsert('permissions', missingPermissionRows, {});
      console.log(`✅ Inserted ${missingPermissionRows.length} missing permissions from CSV`);
    }

    const [allPermissions] = await queryInterface.sequelize.query(
      `SELECT uuid, permission_code FROM permissions`,
    );
    const permMap = Object.fromEntries(allPermissions.map((p) => [p.permission_code, p.uuid]));

    await queryInterface.sequelize.query(`
      DELETE FROM role_permissions
      WHERE role_uuid IN (
        SELECT uuid FROM roles
        WHERE role_type IN ('system','super_admin','admin','owner','branch_manager')
      )
    `);

    const rows = [];

    for (const roleType of Object.keys(roleMap)) {
      const roleUuid = roleMap[roleType];
      const permCodes = codesForRoleType(roleType, Object.keys(permMap));

      // De-duplicate in case of overlapping prefixes/codes
      const uniquePermCodes = [...new Set(permCodes)];

      for (const code of uniquePermCodes) {
        const permUuid = permMap[code];
        if (!permUuid) {
          console.warn(`⚠️  Permission not found for code: ${code}`);
          continue;
        }

        rows.push({
          uuid: uuidv4(),
          role_uuid: roleUuid,
          permission_uuid: permUuid,
          created_by: systemUserUuid,
          created_at: now,
          updated_at: now,
        });
      }
    }

    await queryInterface.bulkInsert('role_permissions', rows, {});

    console.log(`✅ Assigned ${rows.length} role-permission pairs across built-in roles`);
  },

  async down(queryInterface) {
    // Remove all role_permissions for built-in roles
    await queryInterface.sequelize.query(`
      DELETE FROM role_permissions
      WHERE role_uuid IN (
        SELECT uuid FROM roles
        WHERE role_type IN ('system','super_admin','admin','owner','branch_manager')
      )
    `);
  },
};
