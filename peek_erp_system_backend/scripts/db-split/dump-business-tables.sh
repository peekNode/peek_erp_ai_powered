#!/usr/bin/env bash
# Schema + data for core-business tables only (from wrongly shared core-system DB).
# Usage: SRC_URL="postgresql://..." ./dump-business-tables.sh

set -euo pipefail

: "${SRC_URL:?Set SRC_URL to source database URL}"

STAMP=$(date +%Y%m%d_%H%M%S)
OUT_DIR="${OUT_DIR:-./db-split-backups}"
mkdir -p "$OUT_DIR"
OUT_FILE="$OUT_DIR/business_tables_${STAMP}.dump"

TABLES=(
  banks bank_transactions brands cash_transactions categories cheques
  credit_payments credits current_stocks customers daily_analytics
  loyalty_points loyalty_points_history products purchase_items
  purchase_return_items purchase_returns purchases sales sales_items
  sales_return_items sales_returns stock_adjustment_items stock_adjustments
  stock_movements sub_categories supplier_contacts supplier_contracts suppliers
)

ARGS=()
for t in "${TABLES[@]}"; do
  ARGS+=(-t "$t")
done

echo "Dumping ${#TABLES[@]} tables to $OUT_FILE"
pg_dump "$SRC_URL" --format=custom --no-owner --no-acl "${ARGS[@]}" -f "$OUT_FILE"
echo "Done: $OUT_FILE"
