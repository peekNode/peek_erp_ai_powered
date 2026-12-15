#!/bin/sh
# Empties the core-business database (products, stock, sales, finance...) and
# restarts core-business, which recreates its tables. core-system data stays.
set -e
cd "$(dirname "$0")/../.."
docker compose stop core-business
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d postgres -qc "DROP DATABASE IF EXISTS peek_erp_core_business WITH (FORCE);" -qc "CREATE DATABASE peek_erp_core_business;"'
since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
docker compose start core-business
echo "waiting for core-business..."
for i in $(seq 1 60); do
  docker compose logs --since "$since" core-business 2>/dev/null | grep -q "running on port" && exit 0
  sleep 3
done
echo "core-business did not report ready" >&2
exit 1
