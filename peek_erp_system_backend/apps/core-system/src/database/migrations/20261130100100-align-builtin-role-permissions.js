'use strict';

/**
 * Align built-in role permissions with the role model in
 * modules/rbac/constants/role-matrix.js (runs once).
 *
 * super_admin/admin lose business operations, owner loses platform-only codes and gains
 * the user / user-role management codes it was missing, branch_manager gains the
 * staff + custom-role management it needs for its branch.
 *
 * On a fresh database the permission catalogue is empty when migrations run, so this is
 * a no-op there; the seed-role-permissions seeder applies the same matrix afterwards.
 */

const { v4: uuidv4 } = require('uuid');
const { codesForRoleType } = require('../../modules/rbac/constants/role-matrix');

const BUILT_IN = ['super_admin', 'admin', 'owner', 'branch_manager'];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const q = (sql, replacements) =>
      queryInterface.sequelize.query(sql, { replacements, type: 'SELECT' });

    const perms = await q(
      'SELECT uuid, permission_code FROM permissions WHERE is_deleted = false AND is_active = true',
    );
    if (!perms.length) return;
    const uuidByCode = new Map(perms.map((p) => [p.permission_code.toUpperCase(), p.uuid]));
    const allCodes = [...uuidByCode.keys()];

    const [systemUser] = await q(
      "SELECT uuid FROM users WHERE account_type = 'system' ORDER BY created_at LIMIT 1",
    );
    const actor = systemUser?.uuid;

    for (const roleType of BUILT_IN) {
      const roles = await q('SELECT uuid FROM roles WHERE role_type = :roleType', { roleType });
      const wanted = new Set(codesForRoleType(roleType, allCodes).map((c) => uuidByCode.get(c)));

      for (const { uuid: roleUuid } of roles) {
        const current = await q(
          'SELECT uuid, permission_uuid, deleted_at FROM role_permissions WHERE role_uuid = :roleUuid',
          { roleUuid },
        );
        const byPerm = new Map(current.map((rp) => [rp.permission_uuid, rp]));

        // Revoke what the role should no longer hold
        const toRevoke = current
          .filter((rp) => !rp.deleted_at && !wanted.has(rp.permission_uuid))
          .map((rp) => rp.uuid);
        if (toRevoke.length) {
          await queryInterface.sequelize.query(
            'UPDATE role_permissions SET deleted_at = NOW(), updated_at = NOW() WHERE uuid IN (:ids)',
            { replacements: { ids: toRevoke } },
          );
        }

        // Restore soft-deleted mappings / insert missing ones
        const toRestore = [];
        const toInsert = [];
        for (const permUuid of wanted) {
          const existing = byPerm.get(permUuid);
          if (!existing) toInsert.push(permUuid);
          else if (existing.deleted_at) toRestore.push(existing.uuid);
        }
        if (toRestore.length) {
          await queryInterface.sequelize.query(
            'UPDATE role_permissions SET deleted_at = NULL, updated_at = NOW() WHERE uuid IN (:ids)',
            { replacements: { ids: toRestore } },
          );
        }
        if (toInsert.length && actor) {
          const now = new Date();
          await queryInterface.bulkInsert(
            'role_permissions',
            toInsert.map((permission_uuid) => ({
              uuid: uuidv4(),
              role_uuid: roleUuid,
              permission_uuid,
              created_by: actor,
              created_at: now,
              updated_at: now,
            })),
          );
        }
      }
    }
  },

  async down() {
    // Data alignment is not reversible; re-run the role-permission seeder to restore defaults.
  },
};
