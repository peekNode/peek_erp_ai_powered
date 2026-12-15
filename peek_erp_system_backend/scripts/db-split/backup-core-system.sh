#!/usr/bin/env bash
# Full logical backup of the core-system database (run BEFORE any migration).
# Usage: SRC_URL="postgresql://user:pass@host:5432/peek_erp_core_system" ./backup-core-system.sh

set -euo pipefail

: "${SRC_URL:?Set SRC_URL to postgresql://.../database_name}"
STAMP=$(date +%Y%m%d_%H%M%S)_$$
OUT_DIR="${OUT_DIR:-./db-split-backups}"
mkdir -p "$OUT_DIR"

DB_NAME=$(printf '%s' "$SRC_URL" | sed -n 's|.*/||p')
OUT_FILE="$OUT_DIR/${DB_NAME}_full_${STAMP}.dump"

echo "Backing up to $OUT_FILE"
pg_dump "$SRC_URL" --format=custom --no-owner --no-acl -f "$OUT_FILE"

echo "Done."
