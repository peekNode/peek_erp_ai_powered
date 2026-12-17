/**
 * Single source of truth for report definitions.
 *
 * NOTE: keys here are stable API identifiers.
 */

const REPORTS = [
  // ───────────────────────────────── Sales ──────────────────────────────────
  {
    key: 'sales.daily',
    category: 'Sales',
    name: 'Daily Sales Summary',
    description: 'Revenue, discounts, order counts by day.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['start_date', 'end_date', 'branch_id', 'payment_method'],
    defaultSort: { by: 'date', dir: 'asc' },
  },
  {
    key: 'sales.product',
    category: 'Sales',
    name: 'Product-wise Sales',
    description: 'Quantity and revenue per product.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['start_date', 'end_date', 'branch_id', 'product_id', 'category_id'],
    defaultSort: { by: 'revenue', dir: 'desc' },
  },
  {
    key: 'sales.customer',
    category: 'Sales',
    name: 'Customer-wise Sales',
    description: 'Orders and spend per customer.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['start_date', 'end_date', 'branch_id', 'customer_id'],
    defaultSort: { by: 'revenue', dir: 'desc' },
  },

  // ───────────────────────────────── Stock ──────────────────────────────────
  {
    key: 'stock.current',
    category: 'Stock',
    name: 'Current Stock',
    description: 'Available quantity and valuation snapshot.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['branch_id', 'product_id', 'category_id', 'stock_status'],
    defaultSort: { by: 'available_quantity', dir: 'asc' },
  },
  {
    key: 'stock.movement',
    category: 'Stock',
    name: 'Stock Movement',
    description: 'In/out movement over time.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['start_date', 'end_date', 'branch_id', 'product_id', 'movement_type'],
    defaultSort: { by: 'moved_at', dir: 'desc' },
  },
  {
    key: 'stock.low',
    category: 'Stock',
    name: 'Low Stock',
    description: 'Products at or below low stock threshold.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['branch_id', 'category_id'],
    defaultSort: { by: 'available_quantity', dir: 'asc' },
  },
  {
    key: 'stock.expiry',
    category: 'Stock',
    name: 'Expiry Report',
    description: 'Stock batches expiring in a selected window.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['start_date', 'end_date', 'branch_id', 'product_id'],
    defaultSort: { by: 'expiry_date', dir: 'asc' },
  },

  // ───────────────────────────────── Finance ────────────────────────────────
  {
    key: 'finance.cashflow',
    category: 'Finance',
    name: 'Cash Flow',
    description: 'Cash in/out totals over time.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['start_date', 'end_date', 'branch_id', 'payment_method'],
    defaultSort: { by: 'date', dir: 'asc' },
  },
  {
    key: 'finance.credits',
    category: 'Finance',
    name: 'Credit Summary',
    description: 'Outstanding credits and status by customer.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['start_date', 'end_date', 'branch_id', 'customer_id', 'status'],
    defaultSort: { by: 'balance', dir: 'desc' },
  },
  {
    key: 'finance.cheques',
    category: 'Finance',
    name: 'Cheque Status',
    description: 'Cheque pipeline statuses and amounts.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['start_date', 'end_date', 'branch_id', 'status'],
    defaultSort: { by: 'due_date', dir: 'asc' },
  },
  {
    key: 'finance.bank_tx',
    category: 'Finance',
    name: 'Bank Transactions',
    description: 'Bank transactions list with running totals.',
    permissions: { read: 'BACKEND:RETAIL:REPORT:READ', export: 'BACKEND:RETAIL:REPORT:EXPORT' },
    filters: ['start_date', 'end_date', 'branch_id', 'bank_uuid', 'direction'],
    defaultSort: { by: 'date', dir: 'desc' },
  },
];

/** What plans with "basic" reports include. */
const BASIC_REPORTS = ['sales.daily', 'sales.product', 'stock.current', 'stock.low'];

module.exports = {
  REPORTS,
  BASIC_REPORTS,
};
