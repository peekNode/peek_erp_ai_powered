'use strict';

const { syncCodeSequences } = require('../sync-code-sequences');

const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcrypt');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();

    // ───────────────────────────────────────────────
    // 1. Create first system USER first
    // ───────────────────────────────────────────────
    const systemUserUuid = uuidv4();

    await queryInterface.bulkInsert(
      'users',
      [
        {
          uuid: systemUserUuid,
          user_code: 'USR-00000001',
          username: 'system',
          email: 'system@internal.local',
          first_name: 'System',
          last_name: 'Account',
          account_type: 'system',
          status: 'active',
          is_deleted: false,
          created_by: systemUserUuid, // self-reference is okay here
          created_at: now,
          updated_at: now,
        },
      ],
      {},
    );

    // ───────────────────────────────────────────────
    // 2. Create SYSTEM role — now using the existing user uuid
    // ───────────────────────────────────────────────
    const systemRoleUuid = uuidv4();

    await queryInterface.bulkInsert(
      'roles',
      [
        {
          uuid: systemRoleUuid,
          role_code: 'ROLE-00000001',
          name: 'System',
          description: 'Built-in system role - full unrestricted access',
          role_type: 'system',
          priority: 0,
          is_active: true,
          created_by: systemUserUuid, // ← now valid FK
          created_at: now,
          updated_at: now,
        },
      ],
      {},
    );

    // ───────────────────────────────────────────────
    // 3. Assign SYSTEM role to the system user
    // ───────────────────────────────────────────────
    await queryInterface.bulkInsert(
      'user_roles',
      [
        {
          uuid: uuidv4(),
          user_uuid: systemUserUuid,
          role_uuid: systemRoleUuid,
          branch_uuid: null,
          assigned_at: now,
          assigned_by: systemUserUuid,
          expires_at: null,
          is_active: true,
          is_deleted: false,
          created_at: now,
          updated_at: now,
        },
      ],
      {},
    );

    // ───────────────────────────────────────────────
    // 4. Create user_security record
    // ───────────────────────────────────────────────
    const plainPassword = 'sYst3m!B00tStr4p2026'; // ← CHANGE THIS!
    const passwordHash = await bcrypt.hash(plainPassword, 12);

    await queryInterface.bulkInsert(
      'user_security',
      [
        {
          uuid: uuidv4(),
          user_uuid: systemUserUuid,
          password_hash: passwordHash,
          pin_hash: null,
          password_changed_at: null,
          two_factor_enabled: false,
          two_factor_secret: null,
          two_factor_recovery_codes: null,
          last_failed_login_attempt: null,
          failed_login_count: 0,
          lockout_until: null,
          last_login_at: null,
          last_logout_at: null,
          password_change_required: true, // force change on first login
          created_by: systemUserUuid,
          created_at: now,
          updated_at: now,
        },
      ],
      {},
    );

    console.log(`
      System bootstrap complete:
      • User:     system / system@internal.local
      • Password: sYst3m!B00tStr4p2026   ← CHANGE IMMEDIATELY!
      • Role:     System (ROLE-00000001)
    `);

    // Fixed codes were inserted above; move the sequences past them.
    await syncCodeSequences(queryInterface);
  },

  async down(queryInterface) {
    // Order matters because of FK constraints
    const [[{ user_uuid }]] = await queryInterface.sequelize.query(
      `SELECT user_uuid FROM user_roles WHERE role_uuid = (
        SELECT uuid FROM roles WHERE role_code = 'ROLE-00000001'
      ) LIMIT 1`,
    );

    if (user_uuid) {
      await queryInterface.bulkDelete('user_security', { user_uuid }, {});
      await queryInterface.bulkDelete('user_roles', { user_uuid }, {});
      await queryInterface.bulkDelete('users', { uuid: user_uuid }, {});
      await queryInterface.bulkDelete('roles', { role_code: 'ROLE-00000001' }, {});
    }
  },
};
