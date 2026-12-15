'use strict';

/**
 * Some codes were made unique twice: once with the table (`…_key`) and once by a later
 * migration (`…_unique`). Keeps the second and drops the first.
 */
const DUPLICATES = [
  ['branches', 'branch_code'],
  ['business', 'business_code'],
  ['permissions', 'permission_code'],
  ['roles', 'role_code'],
  ['tokens', 'token_id'],
  ['user_security', 'user_uuid'],
  ['users', 'email'],
  ['users', 'user_code'],
  ['users', 'username'],
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    for (const [table, column] of DUPLICATES) {
      const [[kept]] = await queryInterface.sequelize.query(
        `SELECT 1 FROM pg_indexes WHERE schemaname = current_schema()
          AND tablename = '${table}' AND indexname = '${table}_${column}_unique'`,
      );
      if (kept) {
        await queryInterface.sequelize.query(
          `ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS "${table}_${column}_key"`,
        );
      }
    }
  },

  async down(queryInterface) {
    for (const [table, column] of DUPLICATES) {
      await queryInterface.addConstraint(table, {
        fields: [column],
        type: 'unique',
        name: `${table}_${column}_key`,
      });
    }
  },
};
