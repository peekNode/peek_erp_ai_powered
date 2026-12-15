const path = require('path');
require('dotenv').config({ override: true, path: path.resolve(__dirname, '../.env') });

require('./globals/logger');
const app = require('./app');

const { sequelize, testConnection } = require('./config/database');
const { applyUniqueRules } = require('./config/uniqueRules');

const PORT = process.env.PORT || 3002;

process.on('unhandledRejection', (reason) => {
  console.error('❌ [core-business] Unhandled Rejection:', reason);
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  console.error('❌ [core-business] Uncaught Exception:', err);
  process.exit(1);
});

async function startServer() {
  await testConnection();

  // Drop the old FK on purchase_items.stock_uuid → current_stock before sync,
  // because it was changed to reference products instead.
  // This is safe to run repeatedly; it's a no-op if the constraint doesn't exist.
  try {
    await sequelize.query(`
      DO $$
      DECLARE
        r RECORD;
      BEGIN
        FOR r IN
          SELECT tc.constraint_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
          JOIN information_schema.referential_constraints rc
            ON tc.constraint_name = rc.constraint_name
          JOIN information_schema.table_constraints ccu
            ON rc.unique_constraint_name = ccu.constraint_name
          WHERE tc.constraint_type = 'FOREIGN KEY'
            AND tc.table_name = 'purchase_items'
            AND kcu.column_name = 'stock_uuid'
            AND ccu.table_name = 'current_stocks'
        LOOP
          EXECUTE 'ALTER TABLE purchase_items DROP CONSTRAINT IF EXISTS "' || r.constraint_name || '"';
        END LOOP;
      END $$;
    `);
  } catch (e) {
    // Non-fatal: proceed even if the query fails (e.g., constraints already fixed)
    console.warn('[core-business] FK migration warning (non-fatal):', e.message);
  }

  await applyUniqueRules(sequelize);
  await sequelize.sync({ alter: true });

  // sync({ alter: true }) re-types every column, which drops PostgreSQL's planner statistics.
  // Without them reports over a large sales history pick plans that run for minutes.
  sequelize
    .query('ANALYZE')
    .catch((e) => console.warn('[core-business] ANALYZE failed (non-fatal):', e.message));

  // Peek Intelligence keeps its tables in a separate `ai` schema. Without it only the
  // assistant fails; the rest of the service must still start.
  try {
    await require('./modules/intelligence/db').initIntelligenceDb();
    require('./modules/intelligence/suggestions/service').startSuggestionRefresh();
  } catch (e) {
    console.error('[core-business] AI schema setup failed:', e.message);
  }

  // Start settings cache (fetches from core-system; graceful fallback on failure)
  const { startSettingsCache } = require('./services/settings.cache');
  startSettingsCache();

  // Start background notification scheduler (overdue credits, due installments, expiry alerts)
  const { startNotificationScheduler } = require('./jobs/notification.scheduler');
  startNotificationScheduler();

  const server = app.listen(PORT, () => {
    console.log('core-business running on port ' + PORT);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`❌ [core-business] Port ${PORT} is already in use.`);
    } else {
      console.error(`❌ [core-business] Server error: ${err.message}`);
    }
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('❌ [core-business] Failed to start:', err.message);
  process.exit(1);
});
