#!/usr/bin/env bash
# Restore a custom-format dump created by dump-business-tables.sh into the business DB.
# Target should be empty or you must have truncated conflicting tables first (with backup).
# Usage: DST_URL="postgresql://.../peek_erp_core_business" ./restore-business-tables.sh /path/to/business_tables_*.dump

set -euo pipefail

: "${DST_URL:?Set DST_URL to peek_erp_core_business URL}"
: "${1:?Pass path to .dump file}"

JOBS="${JOBS:-4}"
CLEAN_FLAGS=()
if [[ "${RESTORE_CLEAN:-}" == "1" ]]; then
  CLEAN_FLAGS=(--clean --if-exists)
  echo "Using --clean --if-exists (drops existing objects from dump before restore)"
fi

echo "Restoring to $DST_URL (jobs=$JOBS)"
pg_restore -d "$DST_URL" --no-owner --no-acl --jobs="$JOBS" "${CLEAN_FLAGS[@]}" "$1" || {
  echo "If restore failed on FK order, retry as superuser with session_replication_role or fix errors above."
  exit 1
}
echo "Done. Run 02-verify-row-counts.sql on both databases."
