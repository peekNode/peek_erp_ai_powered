#!/bin/sh
# Back up the three databases into one folder. Run in the project folder:
#   sh docker/backup.sh                                          (this computer)
#   COMPOSE_FILE=docker-compose.prod.yml sh docker/backup.sh     (server)
set -e
umask 077
DIR=${1:-backups/$(date +%Y-%m-%d_%H%M%S)}
mkdir -p "$DIR"
for DB in core_system core_business notification; do
  docker compose exec -T postgres sh -c "pg_dump -U \"\$POSTGRES_USER\" -Fc peek_erp_$DB" > "$DIR/$DB.dump"
done
echo "$DIR"
