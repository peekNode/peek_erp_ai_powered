#!/bin/sh
# core-system startup: run migrations, then seed once if the DB has no system user.
set -e
cd /app/apps/core-system
C="npx sequelize-cli --config ./sequelize-cli.js"

$C db:migrate

HAS_SYSTEM_USER=$(node -e '
const { Client } = require("pg");
const c = new Client({ host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
c.connect()
  .then(() => c.query("SELECT 1 FROM users WHERE email = $1 LIMIT 1", ["system@internal.local"]))
  .then((r) => { console.log(r.rowCount); return c.end(); })
  .catch((e) => { console.error(e.message); process.exit(1); });
')

if [ "$HAS_SYSTEM_USER" = "0" ]; then
  echo "[core-system] Empty database - running seeders..."
  # Order matters: later seeders look up rows created by earlier ones.
  for s in create-first-system-user seed-default-permissions seed-default-roles \
           seed-role-permissions seed-business-branch-permissions seed-permission-groups; do
    $C db:seed --seed "$s.js"
  done
fi

# Settings catalogue (categories + definitions). Idempotent (findOrCreate), so it
# runs on every start and also fills in DBs created before it was added here.
echo "[core-system] Seeding settings catalogue..."
node /app/scripts/seed-settings-direct.js
