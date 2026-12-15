-- Optional: list FK constraints involving business tables (public schema).
-- Use to validate drop order or detect unexpected links before DROP.

SELECT
  tc.table_name AS from_table,
  kcu.column_name AS from_column,
  ccu.table_name AS to_table,
  tc.constraint_name
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
  AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage ccu
  ON ccu.constraint_name = tc.constraint_name
  AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_schema = 'public'
  AND (
    tc.table_name IN (
      'banks','bank_transactions','brands','cash_transactions','categories','cheques',
      'credit_payments','credits','current_stocks','customers','daily_analytics',
      'loyalty_points','loyalty_points_history','products','purchase_items',
      'purchase_return_items','purchase_returns','purchases','sales','sales_items',
      'sales_return_items','sales_returns','stock_adjustment_items','stock_adjustments',
      'stock_movements','sub_categories','supplier_contacts','supplier_contracts','suppliers'
    )
    OR ccu.table_name IN (
      'banks','bank_transactions','brands','cash_transactions','categories','cheques',
      'credit_payments','credits','current_stocks','customers','daily_analytics',
      'loyalty_points','loyalty_points_history','products','purchase_items',
      'purchase_return_items','purchase_returns','purchases','sales','sales_items',
      'sales_return_items','sales_returns','stock_adjustment_items','stock_adjustments',
      'stock_movements','sub_categories','supplier_contacts','supplier_contracts','suppliers'
    )
  )
ORDER BY from_table, tc.constraint_name;
