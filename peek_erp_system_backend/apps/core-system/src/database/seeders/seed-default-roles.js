'use strict';

const { syncCodeSequences } = require('../sync-code-sequences');

const { v4: uuidv4 } = require('uuid');

/**
 * Seeds built-in roles (super_admin → admin → owner → branch_manager)
 * and links them in roles_hierarchy under the existing system role.
 *
 * Depends on: create-first-system-user (system user + system role must exist)
 */

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();

    // ─── Resolve system user & system role from DB ───────────────────────────
    const [[systemUser]] = await queryInterface.sequelize.query(
      `SELECT uuid FROM users WHERE email = 'system@internal.local' LIMIT 1`,
    );
    if (!systemUser) throw new Error('System user not found — run create-first-system-user first');

    const [[systemRole]] = await queryInterface.sequelize.query(
      `SELECT uuid FROM roles WHERE role_code = 'ROLE-00000001' LIMIT 1`,
    );
    if (!systemRole) throw new Error('System role not found — run create-first-system-user first');

    const systemUserUuid = systemUser.uuid;
    const systemRoleUuid = systemRole.uuid;

    // ─── Define the 4 built-in roles ─────────────────────────────────────────
    const superAdminUuid = uuidv4();
    const adminUuid = uuidv4();
    const ownerUuid = uuidv4();
    const branchManagerUuid = uuidv4();

    const roles = [
      {
        uuid: superAdminUuid,
        role_code: 'ROLE-00000002',
        name: 'Super Admin',
        description:
          'Full system access — can manage all roles, users, and permissions except system',
        role_type: 'super_admin',
        priority: 1,
        is_active: true,
        created_by: systemUserUuid,
        created_at: now,
        updated_at: now,
      },
      {
        uuid: adminUuid,
        role_code: 'ROLE-00000003',
        name: 'Admin',
        description: 'Can manage users, roles, and permissions below admin level',
        role_type: 'admin',
        priority: 2,
        is_active: true,
        created_by: systemUserUuid,
        created_at: now,
        updated_at: now,
      },
      {
        uuid: ownerUuid,
        role_code: 'ROLE-00000004',
        name: 'Owner',
        description:
          'Business owner — manages branch managers and custom roles within their domain',
        role_type: 'owner',
        priority: 3,
        is_active: true,
        created_by: systemUserUuid,
        created_at: now,
        updated_at: now,
      },
      {
        uuid: branchManagerUuid,
        role_code: 'ROLE-00000005',
        name: 'Branch Manager',
        description: 'Branch-level access — can create custom roles for their branch only',
        role_type: 'branch_manager',
        priority: 4,
        is_active: true,
        created_by: systemUserUuid,
        created_at: now,
        updated_at: now,
      },
    ];

    await queryInterface.bulkInsert('roles', roles, {});

    // ─── Build hierarchy chain ─────────────────────────────────────────────
    // system → super_admin → admin → owner → branch_manager
    const hierarchyChain = [
      { parent_role_uuid: systemRoleUuid, child_role_uuid: superAdminUuid },
      { parent_role_uuid: superAdminUuid, child_role_uuid: adminUuid },
      { parent_role_uuid: adminUuid, child_role_uuid: ownerUuid },
      { parent_role_uuid: ownerUuid, child_role_uuid: branchManagerUuid },
    ];

    await queryInterface.bulkInsert(
      'roles_hierarchy',
      hierarchyChain.map((h) => ({
        uuid: uuidv4(),
        ...h,
        created_at: now,
        updated_at: now,
      })),
      {},
    );

    console.log('✅ Default roles seeded: super_admin, admin, owner, branch_manager');
    console.log(
      '✅ Hierarchy chain created: system → super_admin → admin → owner → branch_manager',
    );

    // Fixed codes were inserted above; move the sequences past them.
    await syncCodeSequences(queryInterface);
  },

  async down(queryInterface) {
    const roleCodes = ['ROLE-00000002', 'ROLE-00000003', 'ROLE-00000004', 'ROLE-00000005'];

    // Get UUIDs to delete hierarchy records first
    const [roles] = await queryInterface.sequelize.query(
      `SELECT uuid FROM roles WHERE role_code IN ('ROLE-00000002','ROLE-00000003','ROLE-00000004','ROLE-00000005')`,
    );
    const uuids = roles.map((r) => r.uuid);

    if (uuids.length > 0) {
      const uuidList = uuids.map((u) => `'${u}'`).join(',');
      await queryInterface.sequelize.query(
        `DELETE FROM roles_hierarchy WHERE parent_role_uuid IN (${uuidList}) OR child_role_uuid IN (${uuidList})`,
      );
      await queryInterface.sequelize.query(
        `DELETE FROM roles WHERE role_code IN (${roleCodes.map((c) => `'${c}'`).join(',')})`,
      );
    }
  },
};
