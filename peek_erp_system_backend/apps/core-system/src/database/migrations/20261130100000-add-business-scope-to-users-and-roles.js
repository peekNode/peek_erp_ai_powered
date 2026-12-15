'use strict';

/**
 * Tenant scoping for RBAC.
 *  - users.business_uuid: the business a (non-platform) user belongs to. NULL for platform
 *    accounts (system / super admin / admin).
 *  - roles.business_uuid: owning business of a custom role. NULL for built-in roles and
 *    platform-wide custom roles.
 *
 * Backfill: users with a branch-scoped role inherit that branch's business; when exactly
 * one business exists, the remaining non-platform users (owners, unassigned staff) are
 * linked to it.
 */

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const fk = {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'business', key: 'uuid' },
      onUpdate: 'CASCADE',
    };

    await queryInterface.addColumn('users', 'business_uuid', { ...fk, onDelete: 'SET NULL' });
    await queryInterface.addIndex('users', ['business_uuid'], { name: 'users_business_uuid_idx' });

    await queryInterface.addColumn('roles', 'business_uuid', { ...fk, onDelete: 'CASCADE' });
    await queryInterface.addIndex('roles', ['business_uuid'], { name: 'roles_business_uuid_idx' });

    // ── Backfill users.business_uuid ─────────────────────────────────────
    await queryInterface.sequelize.query(`
      UPDATE users u
         SET business_uuid = b.business_uuid
        FROM user_roles ur
        JOIN branches b ON b.uuid = ur.branch_uuid
       WHERE ur.user_uuid = u.uuid
         AND ur.is_active = true AND ur.is_deleted = false
         AND u.business_uuid IS NULL
    `);

    const [businesses] = await queryInterface.sequelize.query(
      'SELECT uuid FROM business WHERE deleted_at IS NULL',
    );
    if (businesses.length === 1) {
      await queryInterface.sequelize.query(
        `
        UPDATE users u
           SET business_uuid = :business
         WHERE u.business_uuid IS NULL
           AND u.account_type <> 'system'
           AND NOT EXISTS (
             SELECT 1 FROM user_roles ur JOIN roles r ON r.uuid = ur.role_uuid
              WHERE ur.user_uuid = u.uuid AND ur.is_active = true AND ur.is_deleted = false
                AND r.role_type IN ('system', 'super_admin', 'admin')
           )
        `,
        { replacements: { business: businesses[0].uuid } },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('roles', 'roles_business_uuid_idx');
    await queryInterface.removeColumn('roles', 'business_uuid');
    await queryInterface.removeIndex('users', 'users_business_uuid_idx');
    await queryInterface.removeColumn('users', 'business_uuid');
  },
};
