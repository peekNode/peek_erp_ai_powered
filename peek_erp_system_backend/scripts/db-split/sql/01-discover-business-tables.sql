-- Run against the database where core-business tables may have been created by mistake
-- (typically peek_erp_core_system). Lists which expected business tables exist and their size.

WITH business_tables AS (
  SELECT unnest(ARRAY[
    'banks','bank_transactions','brands','cash_transactions','categories','cheques',
    'credit_payments','credits','current_stocks','customers','daily_analytics',
    'loyalty_points','loyalty_points_history','products','purchase_items',
    'purchase_return_items','purchase_returns','purchases','sales','sales_items',
    'sales_return_items','sales_returns','stock_adjustment_items','stock_adjustments',
    'stock_movements','sub_categories','supplier_contacts','supplier_contracts','suppliers'
  ]) AS t
)
SELECT c.relname AS table_name, pg_total_relation_size(c.oid) AS total_bytes
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN business_tables b ON b.t = c.relname
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY 1;
