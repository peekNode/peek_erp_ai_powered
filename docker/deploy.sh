#!/bin/sh
# Update the server to the newest version of the release branch: sh docker/deploy.sh
set -e
cd "$(dirname "$0")/.."
export COMPOSE_FILE=docker-compose.prod.yml
test -s .env || { echo "No .env, see README: Server"; exit 1; }

git pull --ff-only origin release
# One at a time: the backend services share one image, and newer Docker refuses parallel
# builds of the same image ("already exists")
COMPOSE_PARALLEL_LIMIT=1 docker compose build
# Keep a backup of the data from before the update
if [ -n "$(docker compose ps -q postgres)" ]; then sh docker/backup.sh; fi
docker compose up -d --remove-orphans

i=0
until [ "$(curl -s -m 5 -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' \
  "http://127.0.0.1:${GATEWAY_PORT:-15800}/api/v1/auth/login")" = 400 ]; do
  i=$((i + 1))
  if [ $i -gt 90 ]; then docker compose ps; docker compose logs --tail 30; echo "The app did not start"; exit 1; fi
  sleep 2
done
echo "Running: $(git log --oneline -1)"
