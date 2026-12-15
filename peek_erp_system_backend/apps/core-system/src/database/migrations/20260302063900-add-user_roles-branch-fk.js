'use strict';

/**
 * Adds user_roles.branch_uuid -> branches.uuid.
 *
 * This used to live in 20260302063605-create-user_role-table, which runs before
 * the branches table exists, so migrating a fresh database failed. It is
 * idempotent so databases that already have the constraint are unaffected.
 */
const CONSTRAINT = 'user_roles_branch_uuid_fk';

async function constraintExists(queryInterface) {
  const [rows] = await queryInterface.sequelize.query(
    `SELECT 1 FROM pg_constraint WHERE conname = :name LIMIT 1`,
    { replacements: { name: CONSTRAINT } },
  );
  return rows.length > 0;
}

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    if (await constraintExists(queryInterface)) return;

    await queryInterface.addConstraint('user_roles', {
      fields: ['branch_uuid'],
      type: 'foreign key',
      name: CONSTRAINT,
      references: {
        table: 'branches',
        field: 'uuid',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    });
  },

  async down(queryInterface) {
    if (!(await constraintExists(queryInterface))) return;
    await queryInterface.removeConstraint('user_roles', CONSTRAINT);
  },
};
