'use strict';
const { v4: uuidv4 } = require('uuid');

/**
 * Permissions for Business and Branch modules.
 */
const PERMISSIONS = [
  // ── Business ──────────────────────────────────────────────────────────────
  {
    module: 'business',
    resource: 'business',
    action: 'create',
    description: 'Create a new business',
  },
  { module: 'business', resource: 'business', action: 'read', description: 'View a business' },
  { module: 'business', resource: 'business', action: 'list', description: 'List all businesses' },
  { module: 'business', resource: 'business', action: 'update', description: 'Update a business' },
  {
    module: 'business',
    resource: 'business',
    action: 'delete',
    description: 'Soft-delete a business',
  },
  // ── Branch ────────────────────────────────────────────────────────────────
  { module: 'branch', resource: 'branch', action: 'create', description: 'Create a new branch' },
  { module: 'branch', resource: 'branch', action: 'read', description: 'View a branch' },
  { module: 'branch', resource: 'branch', action: 'list', description: 'List all branches' },
  { module: 'branch', resource: 'branch', action: 'update', description: 'Update a branch' },
  { module: 'branch', resource: 'branch', action: 'delete', description: 'Soft-delete a branch' },
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();

    const [[systemUser]] = await queryInterface.sequelize.query(
      `SELECT uuid FROM users WHERE email = 'system@internal.local' LIMIT 1`,
    );
    if (!systemUser) throw new Error('System user not found. Run system seed first.');

    const systemUserUuid = systemUser.uuid;

    const rows = PERMISSIONS.map((p) => ({
      uuid: uuidv4(),
      permission_code: `${p.module.toUpperCase()}:${p.resource.toUpperCase()}:${p.action.toUpperCase()}`,
      module: p.module,
      resource: p.resource,
      action: p.action,
      description: p.description,
      is_active: true,
      is_deleted: false,
      created_by: systemUserUuid,
      created_at: now,
      updated_at: now,
    }));

    await queryInterface.bulkInsert('permissions', rows, {
      ignoreDuplicates: true,
    });

    console.log(`✅  Seeded ${rows.length} business/branch permissions`);
  },

  async down(queryInterface) {
    const codes = PERMISSIONS.map(
      (p) => `'${p.module.toUpperCase()}:${p.resource.toUpperCase()}:${p.action.toUpperCase()}'`,
    ).join(',');
    await queryInterface.sequelize.query(
      `DELETE FROM permissions WHERE permission_code IN (${codes})`,
    );
  },
};
