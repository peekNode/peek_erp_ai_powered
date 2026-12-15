'use strict';

const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const DEFAULT_LAYER = 'BACKEND';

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

    for (const row of csvPermissionRows) {
      await queryInterface.sequelize.query(
        `
        INSERT INTO permissions
          (uuid, permission_code, layer, module, resource, action, description, is_active, is_deleted, created_by, created_at, updated_at)
        VALUES
          (:uuid, :permission_code, :layer, :module, :resource, :action, :description, true, false, :created_by, :created_at, :updated_at)
        ON CONFLICT (permission_code)
        DO UPDATE SET
          layer = EXCLUDED.layer,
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
            permission_code: row.permission_code,
            layer: row.layer,
            module: row.module,
            resource: row.resource,
            action: row.action,
            description: row.description,
            created_by: systemUserUuid,
            created_at: now,
            updated_at: now,
          },
        },
      );
    }

    console.log(`✅ Seeded/updated ${csvPermissionRows.length} base permissions from CSV`);
  },

  async down(queryInterface) {
    const csvPermissionRows = loadPermissionRowsFromCsv();
    const codes = csvPermissionRows.map((row) => `'${row.permission_code}'`).join(',');

    if (codes) {
      await queryInterface.sequelize.query(
        `DELETE FROM permissions WHERE permission_code IN (${codes})`,
      );
    }
  },
};
