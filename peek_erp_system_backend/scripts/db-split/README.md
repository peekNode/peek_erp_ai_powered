# Split core-business tables from the core-system database

Use this when `core-business` was pointed at `peek_erp_core_system` so retail tables were created there.

## Prerequisites

- `psql`, `pg_dump`, `pg_restore` (PostgreSQL client tools)
- Credentials for source (`peek_erp_core_system`) and target (`peek_erp_core_business`)

## 1. Inventory

```bash
psql "$SRC_URL" -f sql/01-discover-business-tables.sql
```

Expected business tables are listed in the SQL file. Do **not** drop core-system tables: `users`, `roles`, `permissions`, `roles_hierarchy`, `role_permissions`, `user_roles`, `business`, `branches`, `settings_category`, `settings`, `user_setting`, `business_setting`, `branch_setting`, `user_security`, `tokens`, `subscription_plan`, `subscription`, `card`, `payment`, `setting_audit_log`, and `SequelizeMeta` when present.

## 2. Backup

```bash
export SRC_URL="postgresql://USER:PASS@HOST:5432/peek_erp_core_system"
./backup-core-system.sh
```

Optionally backup the business target if it already contains data.

## 3. Dump and restore business tables

```bash
export SRC_URL="postgresql://USER:PASS@HOST:5432/peek_erp_core_system"
./dump-business-tables.sh

export DST_URL="postgresql://USER:PASS@HOST:5432/peek_erp_core_business"
# If tables already exist on the target, drop them before restore:
RESTORE_CLEAN=1 ./restore-business-tables.sh ./db-split-backups/business_tables_YYYYMMDD_HHMM.dump
```

## 4. Verify row counts

On **both** databases:

```bash
psql "$SRC_URL" -f sql/02-verify-row-counts.sql
psql "$DST_URL" -f sql/02-verify-row-counts.sql
```

Compare `t` and `n` for every table.

Optional FK audit on source:

```bash
psql "$SRC_URL" -f sql/04-foreign-keys-to-business-tables.sql
```

## 5. Cutover (minimal downtime)

1. Stop **core-business** (no writers to these tables).
2. If data changed since the dump: re-run `dump-business-tables.sh` and `restore-business-tables.sh` (truncate target tables first only with a backup; prefer empty target for final load).
3. Set **core-business** runtime env to the business database (see `apps/core-business/.env.example`): `DB_NAME=peek_erp_core_business` (or `CORE_BUSINESS_DB_NAME` with the same value).
4. Keep **core-system** on `peek_erp_core_system`.
5. Start **core-business** and smoke-test APIs (products, sales, stock).
6. After your validation window, remove business tables from the system DB (see below).

## 6. Drop business tables from core-system

Only after backup, successful restore, matching counts, and stable **core-business** on the correct DB:

```bash
psql "$SRC_URL" -f sql/03-drop-business-tables-from-core-system.sql
```

## Rollback

1. Stop **core-business**.
2. If business tables still exist on `peek_erp_core_system`, point **core-business** back to that database temporarily and restart (misconfiguration state).
3. If tables were dropped, restore from `backup-core-system.sh` output or your infra snapshot.

## Application configuration

`database.js` accepts either `DB_*` or `CORE_BUSINESS_DB_*` / `CORE_SYSTEM_DB_*` so `.env.example` matches runtime. Always ensure **core-business** and **core-system** use **different** `DB_NAME` values in production.
