'use strict';

const fs = require('fs');
const path = require('path');
const { sequelize } = require('../../../config/database');
const { RETENTION_DAYS } = require('../config');
const logger = require('../../../globals/logger');

/** Create or update the `ai` schema and delete conversations past the retention period. */
async function initIntelligenceDb() {
  // Executed as one script without replacements; the file contains no user input.
  await sequelize.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  const purge = async () => {
    const replacements = { days: RETENTION_DAYS };
    for (const [table, column] of [
      ['conversations', 'updated_at'],
      ['tool_executions', 'created_at'],
    ]) {
      await sequelize.query(
        `DELETE FROM ai.${table} WHERE ${column} < now() - make_interval(days => :days)`,
        { replacements },
      );
    }
    // Yesterday's explanations are never shown again
    await sequelize.query("DELETE FROM ai.explanations WHERE created_at < now() - INTERVAL '2 days'");
  };
  await purge();
  setInterval(
    () => purge().catch((e) => logger.warn(`[ai] retention cleanup failed: ${e.message}`)),
    24 * 60 * 60 * 1000,
  ).unref();
}

/**
 * Run AI-schema queries for one tenant. The role and the tenant ids are set LOCAL to the
 * transaction, so nothing leaks to the next user of the pooled connection.
 *
 * @param {{ businessId: string, userId: string }} ctx  from the authenticated request only
 * @param {(q: Function) => Promise<any>} fn  q(sql, replacements) → rows
 */
async function withTenant(ctx, fn) {
  return sequelize.transaction(async (transaction) => {
    await sequelize.query(
      `SELECT set_config('app.business_id', :businessId, true), set_config('app.user_id', :userId, true)`,
      { replacements: { businessId: ctx.businessId, userId: ctx.userId }, transaction },
    );
    await sequelize.query('SET LOCAL ROLE peek_ai_app', { transaction });
    return fn(async (sql, replacements = {}) => {
      const [rows] = await sequelize.query(sql, { replacements, transaction });
      return rows;
    });
  });
}

module.exports = { initIntelligenceDb, withTenant };
