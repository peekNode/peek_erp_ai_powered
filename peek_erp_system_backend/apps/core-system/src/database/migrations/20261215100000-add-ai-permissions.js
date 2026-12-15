'use strict';

/**
 * Add the Peek Intelligence permissions to databases that were seeded before they existed,
 * and give them to the built-in roles according to rbac/constants/role-matrix.js.
 * Custom roles do not get them automatically: the owner grants them where wanted.
 *
 * On a fresh database the catalogue is still empty here, so this is a no-op and the
 * seeders (permissions.csv + role matrix) do the same work.
 */

const { v4: uuidv4 } = require('uuid');
const { codesForRoleType } = require('../../modules/rbac/constants/role-matrix');

const PERMISSIONS = [
  ['ASSISTANT', 'CREATE', 'ask the ai assistant'],
  ['ASSISTANT', 'READ', 'view ai conversations and insights'],
  ['ASSISTANT', 'UPDATE', 'update ai recommendations'],
  ['ASSISTANT', 'DELETE', 'delete own ai conversations'],
  ['USAGE', 'READ', 'view ai usage and cost'],
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const select = (sql, replacements) =>
      queryInterface.sequelize.query(sql, { replacements, type: 'SELECT' });

    const [{ count }] = await select('SELECT COUNT(*)::INT AS count FROM permissions');
    const [actor] = await select(
      "SELECT uuid FROM users WHERE account_type = 'system' ORDER BY created_at LIMIT 1",
    );
    if (!count || !actor) return;

    const now = new Date();
    for (const [resource, action, description] of PERMISSIONS) {
      await queryInterface.sequelize.query(
        `INSERT INTO permissions (uuid, permission_code, layer, module, resource, action, description,
                                  is_active, is_deleted, created_at, updated_at, created_by)
         VALUES (:uuid, :code, 'BACKEND', 'ai', :resource, :action, :description,
                 true, false, :now, :now, :actor)
         ON CONFLICT (permission_code) DO NOTHING`,
        {
          replacements: {
            uuid: uuidv4(),
            code: `BACKEND:AI:${resource}:${action}`,
            resource: resource.toLowerCase(),
            action: action.toLowerCase(),
            description,
            now,
            actor: actor.uuid,
          },
        },
      );
    }

    const perms = await select(
      "SELECT uuid, permission_code FROM permissions WHERE permission_code LIKE 'BACKEND:AI:%'",
    );
    for (const roleType of ['system', 'owner', 'branch_manager']) {
      const wanted = new Set(codesForRoleType(roleType, perms.map((p) => p.permission_code)));
      const roles = await select('SELECT uuid FROM roles WHERE role_type = :roleType', { roleType });
      for (const role of roles) {
        for (const perm of perms.filter((p) => wanted.has(p.permission_code))) {
          await queryInterface.sequelize.query(
            `INSERT INTO role_permissions (uuid, role_uuid, permission_uuid, created_by, created_at, updated_at)
             SELECT :uuid, :role, :perm, :actor, :now, :now
              WHERE NOT EXISTS (SELECT 1 FROM role_permissions
                                 WHERE role_uuid = :role AND permission_uuid = :perm)`,
            { replacements: { uuid: uuidv4(), role: role.uuid, perm: perm.uuid, actor: actor.uuid, now } },
          );
        }
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      "DELETE FROM permissions WHERE permission_code LIKE 'BACKEND:AI:%'",
    );
  },
};
