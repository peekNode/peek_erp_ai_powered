#!/bin/sh
# Restore a backup into EMPTY databases (a fresh server). It refuses to overwrite data.
#   COMPOSE_FILE=docker-compose.prod.yml sh docker/restore.sh backups/<folder>
set -e
DIR=${1:?folder of the backup}
for DB in core_system core_business notification; do test -s "$DIR/$DB.dump"; done

docker compose up -d --wait postgres
q() { docker compose exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d $1 -v ON_ERROR_STOP=1 -Atc \"$2\""; }
for DB in core_system core_business notification; do
  N=$(q peek_erp_$DB "select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema')")
  if [ "$N" != 0 ]; then echo "peek_erp_$DB already has $N tables, nothing was changed"; exit 1; fi
done

# Roles are not part of a database backup; the AI tables need this one
if [ "$(q postgres "select count(*) from pg_roles where rolname = 'peek_ai_app'")" = 0 ]; then
  q postgres "create role peek_ai_app nologin"
fi
for DB in core_system core_business notification; do
  docker compose exec -T postgres sh -c "pg_restore -U \"\$POSTGRES_USER\" -d peek_erp_$DB --exit-on-error --single-transaction" < "$DIR/$DB.dump"
  q peek_erp_$DB "analyze" > /dev/null
  echo "restored peek_erp_$DB"
done
