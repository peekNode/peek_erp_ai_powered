'use strict';

/**
 * Read-only queries the existing analytics services do not cover. Every function takes a
 * `scope` = { businessId, branchIds } built from the authenticated request; branchIds is
 * null for every branch or a non-empty list. Definitions follow the rest of the app:
 * UTC days, completed bills only, cost from the stock batch that was sold.
 */

const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../../config/database');

const select = (sql, scope, replacements = {}) =>
  sequelize.query(sql, {
    type: QueryTypes.SELECT,
    replacements: { ...replacements, businessId: scope.businessId, branchIds: scope.branchIds },
  });

const inScope = (scope, alias) =>
  `${alias}.business_id = :businessId ${scope.branchIds ? `AND ${alias}.branch_id IN (:branchIds)` : ''}`;
const DONE = "s.status = 'completed' AND s.deleted_at IS NULL";
const between = (column, from = ':from', to = ':to') =>
  `${column} >= ${from}::DATE AND ${column} < ${to}::DATE + 1`;

/** Headline figures per branch from the daily analytics the dashboards use. */
const totalsByBranch = (scope, { from, to }) =>
  select(
    `SELECT d.branch_id, SUM(d.total_sales_amount)::FLOAT AS revenue, SUM(d.total_orders_count)::INT AS bills,
            SUM(d.gross_profit_amount)::FLOAT AS gross_profit, SUM(d.net_profit_amount)::FLOAT AS net_profit
       FROM daily_analytics d
      WHERE ${inScope(scope, 'd')} AND d.branch_id IS NOT NULL AND d.analytics_date BETWEEN :from AND :to
      GROUP BY d.branch_id ORDER BY revenue DESC`,
    scope,
    { from, to },
  );

const trend = (scope, { from, to }, unit) =>
  select(
    `SELECT DATE_TRUNC(:unit, d.analytics_date)::DATE::TEXT AS date, SUM(d.total_sales_amount)::FLOAT AS revenue,
            SUM(d.total_orders_count)::INT AS bills, SUM(d.gross_profit_amount)::FLOAT AS gross_profit,
            SUM(d.net_profit_amount)::FLOAT AS net_profit
       FROM daily_analytics d
      WHERE ${inScope(scope, 'd')} AND d.branch_id IS NOT NULL AND d.analytics_date BETWEEN :from AND :to
      GROUP BY 1 ORDER BY 1`,
    scope,
    { from, to, unit },
  );

/** Revenue and margin of each product (or category) in a period and in the one before it. */
function productChange(scope, range, { by = 'product', search = null } = {}) {
  const key = by === 'category' ? "COALESCE(c.name, 'Other')" : 'p.name';
  return select(
    `SELECT ${key} AS name,
            COALESCE(SUM(x.revenue) FILTER (WHERE x.cur), 0)::FLOAT AS revenue,
            COALESCE(SUM(x.revenue) FILTER (WHERE NOT x.cur), 0)::FLOAT AS previous,
            COALESCE(SUM(x.qty) FILTER (WHERE x.cur), 0)::FLOAT AS quantity,
            COALESCE(SUM(x.qty) FILTER (WHERE NOT x.cur), 0)::FLOAT AS previous_quantity,
            COALESCE(SUM(x.revenue - x.cost) FILTER (WHERE x.cur), 0)::FLOAT AS gross_profit,
            COALESCE(SUM(x.revenue - x.cost) FILTER (WHERE NOT x.cur), 0)::FLOAT AS previous_gross_profit
       FROM (SELECT si.product_uuid, s.sold_at >= :from::DATE AND s.sold_at < :to::DATE + 1 AS cur,
                    SUM(si.quantity) AS qty,
                    SUM(si.quantity * (si.selling_price - COALESCE(si.discount_per_unit, 0))) AS revenue,
                    SUM(si.quantity * COALESCE(cs.purchase_price, 0)) AS cost
               FROM sales s
               JOIN sales_items si ON si.sales_uuid = s.uuid
               LEFT JOIN current_stocks cs ON cs.uuid = si.stock_uuid
              WHERE ${inScope(scope, 's')} AND ${DONE}
                AND ((${between('s.sold_at')}) OR (${between('s.sold_at', ':prevFrom', ':prevTo')}))
              GROUP BY 1, 2) x
       JOIN products p ON p.uuid = x.product_uuid
       LEFT JOIN categories c ON c.uuid = p.category_uuid
      ${search ? 'WHERE p.uuid IN (:search)' : ''}
      GROUP BY 1 ORDER BY revenue DESC`,
    scope,
    { ...range, search },
  );
}

/**
 * Stock position per branch and product: on hand (not expired), average daily sales of the
 * last 28 days, deliveries in those days, and stock already ordered but not received.
 */
const stockPosition = (scope, { day, productIds = null } = {}) =>
  select(
    `WITH stock AS (
       SELECT cs.branch_id, cs.product_uuid,
              SUM(cs.available_quantity) FILTER (WHERE cs.expiry_date IS NULL OR cs.expiry_date >= :day::DATE) AS on_hand,
              SUM(cs.available_quantity * cs.purchase_price) AS value,
              COUNT(*) FILTER (WHERE cs.created_at >= :day::DATE - 28) AS deliveries,
              (ARRAY_AGG(cs.purchase_price ORDER BY cs.created_at DESC))[1] AS cost,
              (ARRAY_AGG(cs.selling_price ORDER BY cs.created_at DESC))[1] AS price
         FROM current_stocks cs
        WHERE ${inScope(scope, 'cs')} ${productIds ? 'AND cs.product_uuid IN (:productIds)' : ''}
        GROUP BY 1, 2),
     sold AS (
       SELECT s.branch_id, si.product_uuid, SUM(si.quantity) / 28.0 AS per_day, MAX(s.sold_at) AS last_sold
         FROM sales s JOIN sales_items si ON si.sales_uuid = s.uuid
        WHERE ${inScope(scope, 's')} AND ${DONE} AND s.sold_at >= :day::DATE - 28
              ${productIds ? 'AND si.product_uuid IN (:productIds)' : ''}
        GROUP BY 1, 2),
     due AS (
       SELECT pu.branch_id, cs.product_uuid, SUM(pi.quantity) AS on_order
         FROM purchases pu JOIN purchase_items pi ON pi.purchase_uuid = pu.uuid
         JOIN LATERAL (SELECT COALESCE(
                (SELECT c2.product_uuid FROM current_stocks c2 WHERE c2.uuid = pi.stock_uuid), pi.stock_uuid) AS product_uuid) cs ON true
        WHERE ${inScope(scope, 'pu')} AND pu.status = 'ordered' AND pu.deleted_at IS NULL
        GROUP BY 1, 2)
     SELECT st.branch_id, st.product_uuid AS product_id, p.name AS product, c.name AS category, p.low_stock_threshold::FLOAT AS minimum,
            COALESCE(st.on_hand, 0)::FLOAT AS on_hand, COALESCE(so.per_day, 0)::FLOAT AS per_day,
            COALESCE(du.on_order, 0)::FLOAT AS on_order, st.deliveries::INT AS deliveries, st.value::FLOAT AS value, st.cost::FLOAT AS cost, st.price::FLOAT AS price
       FROM stock st
       JOIN products p ON p.uuid = st.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid = p.category_uuid
       LEFT JOIN sold so ON so.branch_id = st.branch_id AND so.product_uuid = st.product_uuid
       LEFT JOIN due du ON du.branch_id = st.branch_id AND du.product_uuid = st.product_uuid`,
    scope,
    { day, productIds },
  );

/** Batches expiring soon, per branch and product. Already expired ones have days_left < 0. */
const expiring = (scope, { day, days }) =>
  select(
    `SELECT cs.branch_id, cs.product_uuid AS product_id, p.name AS product, MIN(cs.expiry_date)::TEXT AS expiry_date,
            (MIN(cs.expiry_date) - :day::DATE)::INT AS days_left, SUM(cs.available_quantity)::FLOAT AS quantity,
            SUM(cs.available_quantity * cs.purchase_price)::FLOAT AS value
       FROM current_stocks cs JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
      WHERE ${inScope(scope, 'cs')} AND cs.available_quantity > 0 AND cs.expiry_date <= :day::DATE + :days::INT
      GROUP BY 1, 2, 3 ORDER BY value DESC`,
    scope,
    { day, days },
  );

/** Stock written off: expired, damaged, and missing at stock counts. */
const writeOffs = (scope, { from, to }) =>
  select(
    `SELECT a.branch_id, a.adjustment_type::TEXT AS kind, p.name AS product, SUM(i.quantity)::FLOAT AS quantity,
            SUM(i.quantity * i.purchase_price)::FLOAT AS value
       FROM stock_adjustments a JOIN stock_adjustment_items i ON i.stock_adjustment_uuid = a.uuid
       JOIN products p ON p.uuid = i.product_uuid
      WHERE ${inScope(scope, 'a')} AND a.status = 'approved' AND i.adjustment_type = 'decrease'
        AND a.adjustment_type IN ('expired_disposal', 'damage_write_off', 'audit_correction')
        AND ${between('a.created_at')}
      GROUP BY 1, 2, 3 ORDER BY value DESC`,
    scope,
    { from, to },
  );

/** Products whose name contains every word of the search, best sellers first. */
const findProducts = (scope, words) =>
  select(
    `SELECT p.uuid AS id, p.name FROM products p
      WHERE p.business_id = :businessId AND p.deleted_at IS NULL
        AND ${words.map((_w, i) => `p.name ILIKE :w${i}`).join(' AND ')}
      ORDER BY p.name LIMIT 8`,
    scope,
    Object.fromEntries(words.map((w, i) => [`w${i}`, `%${w.replace(/[\\%_]/g, '\\$&')}%`])),
  );

const topCustomers = (scope, { from, to }, limit) =>
  select(
    `SELECT c.name AS customer, COUNT(*)::INT AS bills, SUM(s.total_amount)::FLOAT AS revenue,
            AVG(s.total_amount)::FLOAT AS average_bill, MAX(s.sold_at)::DATE::TEXT AS last_visit
       FROM sales s JOIN customers c ON c.uuid = s.customer_uuid AND c.deleted_at IS NULL
      WHERE ${inScope(scope, 's')} AND ${DONE} AND ${between('s.sold_at')}
      GROUP BY c.uuid, c.name ORDER BY revenue DESC LIMIT :limit`,
    scope,
    { from, to, limit },
  );

/** Customers who used to buy regularly (3+ bills in the year) but not in the last N days. */
const lapsedCustomers = (scope, { day, days, limit }) =>
  select(
    `SELECT c.name AS customer, COUNT(*)::INT AS bills, SUM(s.total_amount)::FLOAT AS revenue,
            MAX(s.sold_at)::DATE::TEXT AS last_visit, (:day::DATE - MAX(s.sold_at)::DATE)::INT AS days_since,
            COUNT(*) OVER ()::INT AS total
       FROM sales s JOIN customers c ON c.uuid = s.customer_uuid AND c.deleted_at IS NULL
      WHERE ${inScope(scope, 's')} AND ${DONE} AND s.sold_at >= :day::DATE - 365
      GROUP BY c.uuid, c.name HAVING COUNT(*) >= 3 AND MAX(s.sold_at) < :day::DATE - :days::INT
      ORDER BY revenue DESC LIMIT :limit`,
    scope,
    { day, days, limit },
  );

const customerCounts = (scope, { from, to }) =>
  select(
    `SELECT COUNT(DISTINCT s.customer_uuid)::INT AS active_customers,
            (SELECT COUNT(*)::INT FROM customers c WHERE ${inScope(scope, 'c')} AND c.deleted_at IS NULL
                AND ${between('c.created_at')}) AS new_customers,
            AVG(s.total_amount)::FLOAT AS average_bill
       FROM sales s WHERE ${inScope(scope, 's')} AND ${DONE} AND ${between('s.sold_at')}`,
    scope,
    { from, to },
  );

/** Operating expenses by type; the same rules as the daily profit calculation. */
const expenses = (scope, range) =>
  select(
    `SELECT SPLIT_PART(COALESCE(e.reason, 'Other'), ' - ', 1) AS expense,
            COALESCE(SUM(e.amount) FILTER (WHERE e.cur), 0)::FLOAT AS amount,
            COALESCE(SUM(e.amount) FILTER (WHERE NOT e.cur), 0)::FLOAT AS previous
       FROM (SELECT ct.reason, ct.amount, ${between('ct.created_at')} AS cur
               FROM cash_transactions ct
              WHERE ${inScope(scope, 'ct')} AND ct.deleted_at IS NULL AND ct.transaction_type = 'out'
                AND COALESCE(ct.connected_party_type, 'other') NOT IN ('supplier', 'customer')
                AND ct.reason NOT LIKE 'Refund for Return %'
                AND ((${between('ct.created_at')}) OR (${between('ct.created_at', ':prevFrom', ':prevTo')}))
             UNION ALL
             SELECT bt.reason, bt.amount, ${between('bt.created_at')}
               FROM bank_transactions bt
              WHERE ${inScope(scope, 'bt')} AND bt.deleted_at IS NULL AND bt.transaction_type = 'debit'
                AND COALESCE(bt.reference_type, '') NOT IN ('purchase', 'sale', 'credit_payment', 'sales_return')
                AND NOT EXISTS (SELECT 1 FROM cheques ch WHERE ch.uuid = bt.reference_uuid AND ch.reason LIKE 'Purchase payment%')
                AND ((${between('bt.created_at')}) OR (${between('bt.created_at', ':prevFrom', ':prevTo')}))) e
      GROUP BY 1 ORDER BY amount DESC`,
    scope,
    range,
  );

/** Open credits per party: what customers owe us, or what we owe suppliers. */
const outstanding = (scope, { day, type }) =>
  select(
    `SELECT COALESCE(cu.name, su.name, 'Unknown') AS party, COUNT(*)::INT AS bills, SUM(x.balance)::FLOAT AS balance,
            COALESCE(SUM(x.balance) FILTER (WHERE x.due_date < :day::DATE), 0)::FLOAT AS overdue,
            COALESCE(SUM(x.balance) FILTER (WHERE x.due_date BETWEEN :day::DATE AND :day::DATE + 7), 0)::FLOAT AS due_7_days,
            GREATEST(MAX(:day::DATE - x.due_date), 0)::INT AS days_overdue
       FROM (SELECT cr.connected_party_uuid, cr.due_date,
                    cr.amount - COALESCE((SELECT SUM(cp.amount) FROM credit_payments cp
                                           WHERE cp.credit_uuid = cr.uuid AND cp.deleted_by IS NULL), 0) AS balance
               FROM credits cr
              WHERE ${inScope(scope, 'cr')} AND cr.deleted_at IS NULL AND cr.status <> 'settled'
                AND cr.credit_type = :type AND cr.connected_party_type = :party) x
       LEFT JOIN customers cu ON cu.uuid = x.connected_party_uuid
       LEFT JOIN suppliers su ON su.uuid = x.connected_party_uuid
      WHERE x.balance > 0 GROUP BY x.connected_party_uuid, 1 ORDER BY overdue DESC, balance DESC`,
    scope,
    { day, type, party: type === 'receivable' ? 'customer' : 'supplier' },
  );

/** Money in and out of the tills and bank accounts. */
const cashFlow = (scope, { from, to }) =>
  select(
    `SELECT f.date::TEXT AS date, SUM(f.money_in)::FLOAT AS money_in, SUM(f.money_out)::FLOAT AS money_out
       FROM (SELECT ct.created_at::DATE AS date, CASE WHEN ct.transaction_type = 'in' THEN ct.amount ELSE 0 END AS money_in,
                    CASE WHEN ct.transaction_type = 'out' THEN ct.amount ELSE 0 END AS money_out
               FROM cash_transactions ct
              WHERE ${inScope(scope, 'ct')} AND ct.deleted_at IS NULL AND ${between('ct.created_at')}
             UNION ALL
             SELECT bt.created_at::DATE, CASE WHEN bt.transaction_type = 'credit' THEN bt.amount ELSE 0 END,
                    CASE WHEN bt.transaction_type = 'debit' THEN bt.amount ELSE 0 END
               FROM bank_transactions bt
              WHERE ${inScope(scope, 'bt')} AND bt.deleted_at IS NULL AND ${between('bt.created_at')}) f
      GROUP BY 1 ORDER BY 1`,
    scope,
    { from, to },
  );

/** Purchases and returns per supplier. */
const suppliers = (scope, range) =>
  select(
    `SELECT su.name AS supplier, COALESCE(a.orders, 0)::INT AS orders, COALESCE(a.amount, 0)::FLOAT AS amount,
            COALESCE(b.amount, 0)::FLOAT AS previous, COALESCE(r.returns, 0)::INT AS returns,
            COALESCE(r.value, 0)::FLOAT AS returned_value
       FROM suppliers su
       LEFT JOIN (SELECT pu.supplier_uuid, COUNT(*) AS orders, SUM(pu.total_amount) AS amount FROM purchases pu
                   WHERE ${inScope(scope, 'pu')} AND pu.deleted_at IS NULL AND pu.status IN ('received', 'partially_returned')
                     AND ${between('pu.purchased_at')} GROUP BY 1) a ON a.supplier_uuid = su.uuid
       LEFT JOIN (SELECT pu.supplier_uuid, SUM(pu.total_amount) AS amount FROM purchases pu
                   WHERE ${inScope(scope, 'pu')} AND pu.deleted_at IS NULL AND pu.status IN ('received', 'partially_returned')
                     AND ${between('pu.purchased_at', ':prevFrom', ':prevTo')} GROUP BY 1) b ON b.supplier_uuid = su.uuid
       LEFT JOIN (SELECT pr.supplier_id, COUNT(*) AS returns, SUM(pr.total_return_amount) AS value
                    FROM purchase_returns pr JOIN purchases pu ON pu.uuid = pr.purchase_id
                   WHERE ${inScope(scope, 'pu')} AND pr.deleted_at IS NULL AND ${between('pr.return_date')}
                   GROUP BY 1) r ON r.supplier_id = su.uuid
      WHERE su.business_id = :businessId AND su.deleted_at IS NULL AND (a.orders > 0 OR b.amount > 0 OR r.returns > 0)
      ORDER BY amount DESC`,
    scope,
    range,
  );

const openPurchases = (scope) =>
  select(
    `SELECT pu.status::TEXT AS status, COUNT(*)::INT AS count, SUM(pu.total_amount)::FLOAT AS amount
       FROM purchases pu WHERE ${inScope(scope, 'pu')} AND pu.deleted_at IS NULL AND pu.status IN ('draft', 'ordered')
      GROUP BY 1`,
    scope,
  );

const findSuppliers = (scope, words) =>
  select(
    `SELECT su.uuid AS id, su.name FROM suppliers su
      WHERE su.business_id = :businessId AND su.deleted_at IS NULL AND COALESCE(su.status, 'active') = 'active'
        AND ${words.map((_w, i) => `su.name ILIKE :w${i}`).join(' AND ')}
      ORDER BY su.name LIMIT 8`,
    scope,
    Object.fromEntries(words.map((w, i) => [`w${i}`, `%${w.replace(/[\\%_]/g, '\\$&')}%`])),
  );

/**
 * The newest received purchase of each product per branch, from suppliers still in use:
 * who delivers it and at what prices. Only purchases inside the scope are considered.
 */
const lastPurchases = (scope, { productIds, supplierId = null }) =>
  select(
    `SELECT DISTINCT ON (pi.stock_uuid, pu.branch_id) pi.stock_uuid AS product_id, pu.branch_id, su.uuid AS supplier_id,
            su.name AS supplier, pi.purchase_price::FLOAT AS unit_cost, pi.selling_price::FLOAT AS selling_price,
            pi.min_price::FLOAT AS min_price, pi.last_price::FLOAT AS last_price, pu.purchased_at
       FROM purchase_items pi
       JOIN purchases pu ON pu.uuid = pi.purchase_uuid AND pu.deleted_at IS NULL
        AND pu.status IN ('received', 'partially_returned')
       JOIN suppliers su ON su.uuid = pu.supplier_uuid AND su.deleted_at IS NULL AND COALESCE(su.status, 'active') = 'active'
      WHERE ${inScope(scope, 'pu')} AND pi.stock_uuid IN (:productIds) ${supplierId ? 'AND su.uuid = :supplierId' : ''}
      ORDER BY pi.stock_uuid, pu.branch_id, pu.purchased_at DESC`,
    scope,
    { productIds, supplierId },
  );

/** Batches with stock, the first to expire first. expired: true = only expired, false = only good ones. */
const batches = (scope, { day, expired, productIds = null, stockIds = null }) =>
  select(
    `SELECT cs.uuid AS stock_id, cs.branch_id, cs.product_uuid AS product_id, p.name AS product,
            cs.expiry_date::TEXT AS expiry_date, cs.available_quantity::FLOAT AS available, cs.purchase_price::FLOAT AS unit_cost
       FROM current_stocks cs JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
      WHERE ${inScope(scope, 'cs')} AND cs.available_quantity > 0
        AND ${expired ? 'cs.expiry_date < :day::DATE' : '(cs.expiry_date IS NULL OR cs.expiry_date >= :day::DATE)'}
        ${productIds ? 'AND cs.product_uuid IN (:productIds)' : ''} ${stockIds ? 'AND cs.uuid IN (:stockIds)' : ''}
      ORDER BY cs.expiry_date NULLS LAST, cs.created_at`,
    scope,
    { day, productIds, stockIds },
  );

/** Which of these products, and whether this supplier, can still be ordered. */
const orderable = async (scope, { productIds, supplierId }) => {
  const [products, suppliers] = await Promise.all([
    select('SELECT uuid AS id FROM products WHERE business_id = :businessId AND deleted_at IS NULL AND uuid IN (:productIds)', scope, { productIds }),
    select(`SELECT uuid AS id FROM suppliers WHERE business_id = :businessId AND deleted_at IS NULL
               AND COALESCE(status, 'active') = 'active' AND uuid = :supplierId`, scope, { supplierId }),
  ]);
  return { products: new Set(products.map((p) => p.id)), supplier: suppliers.length > 0 };
};

/** Two deliveries of the same amount from one supplier to one branch within two days. */
const duplicatePurchases = (scope, { from, to }) =>
  select(
    `SELECT a.purchase_no AS first_no, b.purchase_no AS second_no, a.branch_id, su.name AS supplier,
            a.total_amount::FLOAT AS amount, a.purchased_at::DATE::TEXT AS date
       FROM purchases a
       JOIN purchases b ON b.supplier_uuid = a.supplier_uuid AND b.branch_id = a.branch_id
        AND b.total_amount = a.total_amount AND b.uuid <> a.uuid
        AND (b.purchased_at, b.purchase_no) > (a.purchased_at, a.purchase_no)
        AND b.purchased_at < a.purchased_at + INTERVAL '2 days'
        AND b.status = 'received' AND b.deleted_at IS NULL
       JOIN suppliers su ON su.uuid = a.supplier_uuid
      WHERE ${inScope(scope, 'a')} AND a.status = 'received' AND a.deleted_at IS NULL
        AND a.total_amount >= 10000 AND ${between('a.purchased_at')}
      ORDER BY amount DESC LIMIT 10`,
    scope,
    { from, to },
  );

/** Bills, discounts and refunds per cashier. A refund counts against the cashier of the bill. */
const staffActivity = (scope, { from, to }) =>
  select(
    `SELECT s.created_by AS user_id, s.branch_id,
            COUNT(*) FILTER (WHERE s.status IN ('completed', 'returned', 'partially_returned'))::INT AS bills,
            COALESCE(SUM(s.total_amount) FILTER (WHERE s.status = 'completed'), 0)::FLOAT AS revenue,
            COUNT(*) FILTER (WHERE s.status IN ('returned', 'partially_returned'))::INT AS refunds,
            COUNT(*) FILTER (WHERE s.status = 'cancelled')::INT AS cancelled,
            COALESCE(SUM(s.total_discount) FILTER (WHERE s.status = 'completed'), 0)::FLOAT AS discounts
       FROM sales s
      WHERE ${inScope(scope, 's')} AND s.deleted_at IS NULL AND ${between('s.sold_at')}
      GROUP BY 1, 2 ORDER BY revenue DESC`,
    scope,
    { from, to },
  );

module.exports = {
  totalsByBranch,
  trend,
  productChange,
  stockPosition,
  expiring,
  writeOffs,
  findProducts,
  findSuppliers,
  lastPurchases,
  batches,
  orderable,
  topCustomers,
  lapsedCustomers,
  customerCounts,
  expenses,
  outstanding,
  cashFlow,
  suppliers,
  openPurchases,
  duplicatePurchases,
  staffActivity,
};
