#!/bin/sh
# Back up the three databases into one folder. Run in the project folder:
#   sh docker/backup.sh                                          (this computer)
#   COMPOSE_FILE=docker-compose.prod.yml sh docker/backup.sh     (server)
# KEEP_DAYS=14 also deletes dated backups older than 14 days (the newest 3 always stay).
# Daily on the server, in root's crontab:
#   30 2 * * * cd /opt/peek-erp && COMPOSE_FILE=docker-compose.prod.yml KEEP_DAYS=14 sh docker/backup.sh >> backups/backup.log 2>&1
set -e
umask 077
DIR=${1:-backups/$(date +%Y-%m-%d_%H%M%S)}
mkdir -p "$DIR"
for DB in core_system core_business notification; do
  docker compose exec -T postgres sh -c "pg_dump -U \"\$POSTGRES_USER\" -Fc peek_erp_$DB" > "$DIR/$DB.dump"
done
if [ -n "$KEEP_DAYS" ]; then
  # Only folders named by date, never other ones such as from-computer
  find backups -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9]-*' | sort -r | tail -n +4 |
    while read -r OLD; do
      if [ -n "$(find "$OLD" -maxdepth 0 -mtime +"$KEEP_DAYS")" ]; then rm -rf "$OLD"; fi
    done
fi
echo "$DIR"
