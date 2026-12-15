-- Run on source and destination after restore; counts must match per table.
-- Fails fast if a table is missing (omit missing tables or create empty stubs first).

SELECT 'banks' AS t, COUNT(*)::bigint AS n FROM banks
UNION ALL SELECT 'bank_transactions', COUNT(*) FROM bank_transactions
UNION ALL SELECT 'brands', COUNT(*) FROM brands
UNION ALL SELECT 'cash_transactions', COUNT(*) FROM cash_transactions
UNION ALL SELECT 'categories', COUNT(*) FROM categories
UNION ALL SELECT 'cheques', COUNT(*) FROM cheques
UNION ALL SELECT 'credit_payments', COUNT(*) FROM credit_payments
UNION ALL SELECT 'credits', COUNT(*) FROM credits
UNION ALL SELECT 'current_stocks', COUNT(*) FROM current_stocks
UNION ALL SELECT 'customers', COUNT(*) FROM customers
UNION ALL SELECT 'daily_analytics', COUNT(*) FROM daily_analytics
UNION ALL SELECT 'loyalty_points', COUNT(*) FROM loyalty_points
UNION ALL SELECT 'loyalty_points_history', COUNT(*) FROM loyalty_points_history
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'purchase_items', COUNT(*) FROM purchase_items
UNION ALL SELECT 'purchase_return_items', COUNT(*) FROM purchase_return_items
UNION ALL SELECT 'purchase_returns', COUNT(*) FROM purchase_returns
UNION ALL SELECT 'purchases', COUNT(*) FROM purchases
UNION ALL SELECT 'sales', COUNT(*) FROM sales
UNION ALL SELECT 'sales_items', COUNT(*) FROM sales_items
UNION ALL SELECT 'sales_return_items', COUNT(*) FROM sales_return_items
UNION ALL SELECT 'sales_returns', COUNT(*) FROM sales_returns
UNION ALL SELECT 'stock_adjustment_items', COUNT(*) FROM stock_adjustment_items
UNION ALL SELECT 'stock_adjustments', COUNT(*) FROM stock_adjustments
UNION ALL SELECT 'stock_movements', COUNT(*) FROM stock_movements
UNION ALL SELECT 'sub_categories', COUNT(*) FROM sub_categories
UNION ALL SELECT 'supplier_contacts', COUNT(*) FROM supplier_contacts
UNION ALL SELECT 'supplier_contracts', COUNT(*) FROM supplier_contracts
UNION ALL SELECT 'suppliers', COUNT(*) FROM suppliers
ORDER BY 1;
