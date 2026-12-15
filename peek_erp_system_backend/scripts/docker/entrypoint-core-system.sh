#!/usr/bin/env bash
set -euo pipefail

echo "[core-system] Waiting for postgres..."
until node -e "require('net').connect({host: process.env.DB_HOST || 'postgres', port: Number(process.env.DB_PORT || 5432)}, () => process.exit(0)).on('error',()=>process.exit(1))"
do
  sleep 1
done

echo "[core-system] Running migrations..."
npm -s run migration:up -w core-system

echo "[core-system] Running minimal seed (system + super admin)..."
node scripts/seed-system-complete.js

echo "[core-system] Starting server..."
exec node apps/core-system/src/server.js

