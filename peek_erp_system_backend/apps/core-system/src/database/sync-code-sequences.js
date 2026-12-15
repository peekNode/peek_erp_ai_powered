'use strict';

/**
 * Moves each *_code sequence past the highest code already stored in its table.
 *
 * Seeders insert rows with fixed codes (USR-00000001, ROLE-00000001..5) without
 * calling nextval, so the sequences stayed at 1 and the first real insert reused
 * an existing code (unique violation on users_user_code_key). Never moves a
 * sequence backwards; safe to run any number of times.
 */
const SEQUENCES = [
  { sequence: 'user_code_seq', table: 'users', column: 'user_code' },
  { sequence: 'role_code_seq', table: 'roles', column: 'role_code' },
  { sequence: 'business_code_seq', table: 'business', column: 'business_code' },
  { sequence: 'branch_code_seq', table: 'branches', column: 'branch_code' },
  { sequence: 'token_id_seq', table: 'tokens', column: 'token_id' },
];

async function syncCodeSequences(queryInterface) {
  for (const { sequence, table, column } of SEQUENCES) {
    await queryInterface.sequelize.query(`
      SELECT setval('${sequence}', GREATEST(
        (SELECT COALESCE(MAX(CAST(SUBSTRING(${column} FROM '[0-9]+$') AS BIGINT)), 0) FROM "${table}"),
        (SELECT last_value FROM ${sequence}),
        1
      ))
    `);
  }
}

module.exports = { syncCodeSequences };
