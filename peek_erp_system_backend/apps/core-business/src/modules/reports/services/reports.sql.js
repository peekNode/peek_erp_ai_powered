const { sequelize } = require('../../../models');
const { QueryTypes } = require('sequelize');
const ApiError = require('../../../utils/ApiError');

function normalizeDateInput(v) {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length ? s : null;
}

function dateRange(start, end) {
  const now = new Date();
  const endS = normalizeDateInput(end);
  const startS = normalizeDateInput(start);
  const endD = endS ? new Date(endS) : now;
  const startD = startS ? new Date(startS) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(endD.getTime())) throw ApiError.badRequest('Invalid end date', 'INVALID_DATE');
  if (Number.isNaN(startD.getTime()))
    throw ApiError.badRequest('Invalid start date', 'INVALID_DATE');
  return {
    start: startD.toISOString().split('T')[0],
    end: endD.toISOString().split('T')[0],
  };
}

function withPagination(sql) {
  return `${sql}\n LIMIT :limit OFFSET :offset`;
}

async function queryRows(sql, replacements) {
  return sequelize.query(sql, {
    type: QueryTypes.SELECT,
    replacements,
  });
}

async function queryOne(sql, replacements) {
  const rows = await queryRows(sql, replacements);
  return rows?.[0] || null;
}

function ensureBusiness(businessId) {
  if (!businessId) throw ApiError.badRequest('Missing business context', 'BUSINESS_REQUIRED');
}

// ──────────────────────────────────────────────────────────────────────────────
// Report SQL implementations
// ──────────────────────────────────────────────────────────────────────────────

const ReportsSql = {
  async runPreview({ businessId, reportKey, filters, pagination }) {
    ensureBusiness(businessId);

    const limit = pagination?.limit ?? 50;
    const offset = pagination?.offset ?? 0;

    switch (reportKey) {
      // ─────────────────────────── Sales ───────────────────────────
      case 'sales.daily': {
        const { start, end } = dateRange(filters.start_date, filters.end_date);
        const branchFilter = filters.branch_id ? `AND s.branch_id = :branchId` : '';
        // Payment method filtering depends on sales schema; we provide it only when column exists.
        const paymentFilter = filters.payment_method ? `AND s.payment_method = :paymentMethod` : '';

        const base = `FROM sales s
          WHERE s.business_id = :businessId
            AND s.status = 'completed'
            AND s.deleted_at IS NULL
            AND s.sold_at BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
            ${branchFilter}
            ${paymentFilter}`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              DATE_TRUNC('day', s.sold_at)::DATE AS date,
              COALESCE(SUM(s.total_amount), 0)   AS revenue,
              COALESCE(SUM(s.total_discount),0) AS discounts,
              COUNT(*)::INT                      AS orders,
              COUNT(DISTINCT s.customer_uuid)::INT AS unique_customers
             ${base}
             GROUP BY DATE_TRUNC('day', s.sold_at)
             ORDER BY date ASC`,
          ),
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            paymentMethod: filters.payment_method,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(
          `SELECT COUNT(*)::INT AS total
           FROM (
             SELECT DATE_TRUNC('day', s.sold_at)::DATE AS d
             ${base}
             GROUP BY DATE_TRUNC('day', s.sold_at)
           ) t`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            paymentMethod: filters.payment_method,
          },
        );

        const summary = await queryOne(
          `SELECT
             COALESCE(SUM(s.total_amount), 0)   AS revenue,
             COALESCE(SUM(s.total_discount),0) AS discounts,
             COUNT(*)::INT                      AS orders
           ${base}`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            paymentMethod: filters.payment_method,
          },
        );

        return {
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'revenue', label: 'Revenue' },
            { key: 'discounts', label: 'Discounts' },
            { key: 'orders', label: 'Orders' },
            { key: 'unique_customers', label: 'Unique customers' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: summary || {},
        };
      }

      case 'sales.product': {
        const { start, end } = dateRange(filters.start_date, filters.end_date);
        const branchFilter = filters.branch_id ? `AND s.branch_id = :branchId` : '';
        const productFilter = filters.product_id ? `AND p.uuid = :productId` : '';
        const categoryFilter = filters.category_id ? `AND c.uuid = :categoryId` : '';

        const base = `FROM sales_items si
          JOIN sales s ON s.uuid = si.sales_uuid AND s.deleted_at IS NULL
          JOIN products p ON p.uuid = si.product_uuid AND p.deleted_at IS NULL
          LEFT JOIN categories c ON c.uuid = p.category_uuid AND c.deleted_at IS NULL
          WHERE s.business_id = :businessId
            AND s.status = 'completed'
            AND s.sold_at BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
            ${branchFilter}
            ${productFilter}
            ${categoryFilter}`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              p.uuid AS product_id,
              p.name AS product,
              p.sku  AS sku,
              c.name AS category,
              COALESCE(SUM(si.quantity), 0) AS quantity,
              COALESCE(SUM(si.quantity * si.selling_price), 0) AS revenue,
              COALESCE(SUM(si.discount_per_unit * si.quantity), 0) AS discount
             ${base}
             GROUP BY p.uuid, p.name, p.sku, c.name
             ORDER BY revenue DESC`,
          ),
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            productId: filters.product_id,
            categoryId: filters.category_id,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(
          `SELECT COUNT(*)::INT AS total
           FROM (
             SELECT p.uuid
             ${base}
             GROUP BY p.uuid
           ) t`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            productId: filters.product_id,
            categoryId: filters.category_id,
          },
        );

        const summary = await queryOne(
          `SELECT
            COALESCE(SUM(si.quantity * si.selling_price), 0) AS revenue,
            COALESCE(SUM(si.discount_per_unit * si.quantity), 0) AS discounts,
            COALESCE(SUM(si.quantity), 0) AS quantity
           ${base}`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            productId: filters.product_id,
            categoryId: filters.category_id,
          },
        );

        return {
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'sku', label: 'SKU' },
            { key: 'category', label: 'Category' },
            { key: 'quantity', label: 'Quantity' },
            { key: 'revenue', label: 'Revenue' },
            { key: 'discount', label: 'Discount' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: summary || {},
        };
      }

      case 'sales.customer': {
        const { start, end } = dateRange(filters.start_date, filters.end_date);
        const branchFilter = filters.branch_id ? `AND s.branch_id = :branchId` : '';
        const customerFilter = filters.customer_id ? `AND cu.uuid = :customerId` : '';

        const base = `FROM sales s
          LEFT JOIN customers cu ON cu.uuid = s.customer_uuid AND cu.deleted_at IS NULL
          WHERE s.business_id = :businessId
            AND s.status = 'completed'
            AND s.deleted_at IS NULL
            AND s.sold_at BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
            ${branchFilter}
            ${customerFilter}`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              COALESCE(cu.uuid::text, 'walkin') AS customer_id,
              COALESCE(cu.name, 'Walk-in') AS customer,
              COUNT(*)::INT AS orders,
              COALESCE(SUM(s.total_amount), 0) AS revenue,
              COALESCE(SUM(s.total_discount), 0) AS discounts
             ${base}
             GROUP BY COALESCE(cu.uuid::text, 'walkin'), COALESCE(cu.name, 'Walk-in')
             ORDER BY revenue DESC`,
          ),
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            customerId: filters.customer_id,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(
          `SELECT COUNT(*)::INT AS total
           FROM (
             SELECT COALESCE(cu.uuid::text, 'walkin') AS c
             ${base}
             GROUP BY COALESCE(cu.uuid::text, 'walkin')
           ) t`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            customerId: filters.customer_id,
          },
        );

        const summary = await queryOne(
          `SELECT
             COUNT(*)::INT AS orders,
             COALESCE(SUM(s.total_amount), 0) AS revenue,
             COALESCE(SUM(s.total_discount), 0) AS discounts
           ${base}`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            customerId: filters.customer_id,
          },
        );

        return {
          columns: [
            { key: 'customer', label: 'Customer' },
            { key: 'orders', label: 'Orders' },
            { key: 'revenue', label: 'Revenue' },
            { key: 'discounts', label: 'Discounts' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: summary || {},
        };
      }

      // ─────────────────────────── Stock ───────────────────────────
      case 'stock.current': {
        const branchFilter = filters.branch_id ? `AND cs.branch_id = :branchId` : '';
        const productFilter = filters.product_id ? `AND p.uuid = :productId` : '';
        const categoryFilter = filters.category_id ? `AND c.uuid = :categoryId` : '';

        const base = `FROM current_stocks cs
          JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
          LEFT JOIN categories c ON c.uuid = p.category_uuid AND c.deleted_at IS NULL
          WHERE cs.business_id = :businessId
            ${branchFilter}
            ${productFilter}
            ${categoryFilter}`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              p.uuid AS product_id,
              p.name AS product,
              p.sku  AS sku,
              c.name AS category,
              COALESCE(SUM(cs.available_quantity), 0) AS available_quantity,
              COALESCE(AVG(cs.purchase_price), 0) AS purchase_price,
              COALESCE(AVG(cs.selling_price), 0) AS selling_price,
              MIN(cs.expiry_date) AS expiry_date
             ${base}
             GROUP BY p.uuid, p.name, p.sku, c.name
             ORDER BY available_quantity ASC`,
          ),
          {
            businessId,
            branchId: filters.branch_id,
            productId: filters.product_id,
            categoryId: filters.category_id,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(
          `SELECT COUNT(*)::INT AS total
           FROM (
             SELECT p.uuid
             ${base}
             GROUP BY p.uuid
           ) t`,
          {
            businessId,
            branchId: filters.branch_id,
            productId: filters.product_id,
            categoryId: filters.category_id,
          },
        );

        const summary = await queryOne(
          `SELECT
             COALESCE(SUM(cs.available_quantity), 0) AS total_quantity,
             COALESCE(SUM(cs.available_quantity * cs.purchase_price), 0) AS stock_value
           ${base}`,
          {
            businessId,
            branchId: filters.branch_id,
            productId: filters.product_id,
            categoryId: filters.category_id,
          },
        );

        return {
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'sku', label: 'SKU' },
            { key: 'category', label: 'Category' },
            { key: 'available_quantity', label: 'Available qty' },
            { key: 'purchase_price', label: 'Purchase price' },
            { key: 'selling_price', label: 'Selling price' },
            { key: 'expiry_date', label: 'Nearest expiry' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: summary || {},
        };
      }

      case 'stock.movement': {
        const { start, end } = dateRange(filters.start_date, filters.end_date);
        const branchFilter = filters.branch_id ? `AND sm.branch_id = :branchId` : '';
        const productFilter = filters.product_id ? `AND p.uuid = :productId` : '';
        const typeFilter = filters.movement_type ? `AND sm.movement_type = :movementType` : '';

        const base = `FROM stock_movements sm
          LEFT JOIN products p ON p.uuid = sm.product_uuid AND p.deleted_at IS NULL
          WHERE sm.business_id = :businessId
            AND sm.created_at BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
            ${branchFilter}
            ${productFilter}
            ${typeFilter}`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              sm.created_at::TIMESTAMP AS moved_at,
              sm.movement_type AS movement_type,
              sm.movement_direction AS movement_direction,
              p.name AS product,
              p.sku AS sku,
              CASE
                WHEN sm.movement_direction = 'out' THEN -sm.quantity
                ELSE sm.quantity
              END AS quantity,
              sm.remarks AS note
             ${base}
             ORDER BY sm.created_at DESC`,
          ),
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            productId: filters.product_id,
            movementType: filters.movement_type,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(`SELECT COUNT(*)::INT AS total ${base}`, {
          businessId,
          startDate: start,
          endDate: end,
          branchId: filters.branch_id,
          productId: filters.product_id,
          movementType: filters.movement_type,
        });

        const summary = await queryOne(
          `SELECT
             COALESCE(SUM(CASE WHEN sm.movement_direction = 'in'  THEN sm.quantity ELSE 0 END), 0) AS total_in,
             COALESCE(SUM(CASE WHEN sm.movement_direction = 'out' THEN sm.quantity ELSE 0 END), 0) AS total_out
           ${base}`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            productId: filters.product_id,
            movementType: filters.movement_type,
          },
        );

        return {
          columns: [
            { key: 'moved_at', label: 'Moved at' },
            { key: 'movement_type', label: 'Type' },
            { key: 'movement_direction', label: 'Direction' },
            { key: 'product', label: 'Product' },
            { key: 'sku', label: 'SKU' },
            { key: 'quantity', label: 'Quantity' },
            { key: 'note', label: 'Note' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: summary || {},
        };
      }

      case 'stock.low': {
        const branchFilter = filters.branch_id ? `AND cs.branch_id = :branchId` : '';
        const categoryFilter = filters.category_id ? `AND c.uuid = :categoryId` : '';

        const base = `FROM current_stocks cs
          JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
          LEFT JOIN categories c ON c.uuid = p.category_uuid AND c.deleted_at IS NULL
          WHERE cs.business_id = :businessId
            ${branchFilter}
            ${categoryFilter}`;

        const rows = await queryRows(
          withPagination(
            `WITH product_stock AS (
              SELECT
                p.uuid AS product_id,
                p.name AS product,
                p.sku  AS sku,
                c.name AS category,
                p.low_stock_threshold AS low_stock_threshold,
                COALESCE(SUM(cs.available_quantity), 0) AS available_quantity
              ${base}
              GROUP BY p.uuid, p.name, p.sku, c.name, p.low_stock_threshold
            )
            SELECT *
            FROM product_stock
            WHERE available_quantity > 0
              AND available_quantity <= low_stock_threshold
            ORDER BY available_quantity ASC`,
          ),
          {
            businessId,
            branchId: filters.branch_id,
            categoryId: filters.category_id,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(
          `WITH product_stock AS (
             SELECT p.uuid AS product_id,
                    COALESCE(SUM(cs.available_quantity), 0) AS available_quantity,
                    p.low_stock_threshold AS low_stock_threshold
             ${base}
             GROUP BY p.uuid, p.low_stock_threshold
           )
           SELECT COUNT(*)::INT AS total
           FROM product_stock
           WHERE available_quantity > 0 AND available_quantity <= low_stock_threshold`,
          {
            businessId,
            branchId: filters.branch_id,
            categoryId: filters.category_id,
          },
        );

        return {
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'sku', label: 'SKU' },
            { key: 'category', label: 'Category' },
            { key: 'available_quantity', label: 'Available qty' },
            { key: 'low_stock_threshold', label: 'Low stock threshold' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: {},
        };
      }

      case 'stock.expiry': {
        const { start, end } = dateRange(filters.start_date, filters.end_date);
        const branchFilter = filters.branch_id ? `AND cs.branch_id = :branchId` : '';
        const productFilter = filters.product_id ? `AND p.uuid = :productId` : '';

        const base = `FROM current_stocks cs
          JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
          WHERE cs.business_id = :businessId
            AND cs.expiry_date IS NOT NULL
            AND cs.expiry_date BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
            ${branchFilter}
            ${productFilter}`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              p.name AS product,
              p.sku  AS sku,
              cs.expiry_date::DATE AS expiry_date,
              COALESCE(SUM(cs.available_quantity), 0) AS quantity
             ${base}
             GROUP BY p.name, p.sku, cs.expiry_date::DATE
             ORDER BY cs.expiry_date::DATE ASC`,
          ),
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            productId: filters.product_id,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(
          `SELECT COUNT(*)::INT AS total
           FROM (
             SELECT cs.expiry_date::DATE AS d, cs.product_uuid
             ${base}
             GROUP BY cs.expiry_date::DATE, cs.product_uuid
           ) t`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            productId: filters.product_id,
          },
        );

        return {
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'sku', label: 'SKU' },
            { key: 'expiry_date', label: 'Expiry date' },
            { key: 'quantity', label: 'Quantity' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: {},
        };
      }

      // ─────────────────────────── Finance ─────────────────────────
      case 'finance.cashflow': {
        // Cash flow across cash + bank ledgers.
        const { start, end } = dateRange(filters.start_date, filters.end_date);
        const branchFilterCash = filters.branch_id ? `AND ct.branch_id = :branchId` : '';
        const branchFilterBank = filters.branch_id ? `AND bt.branch_id = :branchId` : '';

        const paymentMethod = String(filters.payment_method || '').toLowerCase();
        const includeCash = !paymentMethod || paymentMethod === 'cash';
        const includeBank = !paymentMethod || paymentMethod === 'bank';

        const base = `FROM (
            ${
              includeCash
                ? `SELECT
                    ct.created_at AS created_at,
                    (ct.transaction_type)::text AS direction,
                    ct.amount::numeric AS amount
                  FROM cash_transactions ct
                  WHERE ct.business_id = :businessId
                    AND ct.deleted_at IS NULL
                    AND ct.created_at BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
                    ${branchFilterCash}`
                : `SELECT NULL::TIMESTAMP AS created_at, NULL::text AS direction, 0::numeric AS amount WHERE FALSE`
            }
            UNION ALL
            ${
              includeBank
                ? `SELECT
                    bt.created_at AS created_at,
                    (CASE WHEN bt.transaction_type = 'credit' THEN 'in' ELSE 'out' END)::text AS direction,
                    bt.amount::numeric AS amount
                  FROM bank_transactions bt
                  WHERE bt.business_id = :businessId
                    AND bt.deleted_at IS NULL
                    AND bt.created_at BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
                    ${branchFilterBank}`
                : `SELECT NULL::TIMESTAMP AS created_at, NULL::text AS direction, 0::numeric AS amount WHERE FALSE`
            }
          ) t
          WHERE t.created_at IS NOT NULL`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              DATE_TRUNC('day', t.created_at)::DATE AS date,
              COALESCE(SUM(CASE WHEN t.direction = 'in'  THEN t.amount ELSE 0 END), 0) AS cash_in,
              COALESCE(SUM(CASE WHEN t.direction = 'out' THEN t.amount ELSE 0 END), 0) AS cash_out
             ${base}
             GROUP BY DATE_TRUNC('day', t.created_at)
             ORDER BY date ASC`,
          ),
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(
          `SELECT COUNT(*)::INT AS total
           FROM (
             SELECT DATE_TRUNC('day', t.created_at)::DATE AS d
             ${base}
             GROUP BY DATE_TRUNC('day', t.created_at)
           ) x`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
          },
        );

        const summary = await queryOne(
          `SELECT
             COALESCE(SUM(CASE WHEN t.direction = 'in'  THEN t.amount ELSE 0 END), 0) AS cash_in,
             COALESCE(SUM(CASE WHEN t.direction = 'out' THEN t.amount ELSE 0 END), 0) AS cash_out
           ${base}`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
          },
        );

        return {
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'cash_in', label: 'Cash in' },
            { key: 'cash_out', label: 'Cash out' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: summary || {},
        };
      }

      case 'finance.credits': {
        const { start, end } = dateRange(filters.start_date, filters.end_date);
        const branchFilter = filters.branch_id ? `AND cr.branch_id = :branchId` : '';
        const customerFilter = filters.customer_id
          ? `AND cr.connected_party_uuid = :customerId`
          : '';
        const statusFilter = filters.status ? `AND cr.status = :status` : '';

        const base = `FROM credits cr
          LEFT JOIN customers cu
            ON cu.uuid = cr.connected_party_uuid
           AND cr.connected_party_type = 'customer'
           AND cu.deleted_at IS NULL
          LEFT JOIN (
            SELECT cp.credit_uuid, COALESCE(SUM(cp.amount), 0) AS paid
            FROM credit_payments cp
            WHERE cp.deleted_by IS NULL
            GROUP BY cp.credit_uuid
          ) pay ON pay.credit_uuid = cr.uuid
          WHERE cr.business_id = :businessId
            AND cr.deleted_at IS NULL
            AND cr.start_date BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
            ${branchFilter}
            ${customerFilter}
            ${statusFilter}`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              COALESCE(cu.uuid, cr.connected_party_uuid) AS customer_id,
              COALESCE(cu.name, 'Customer') AS customer,
              COUNT(*)::INT AS credits,
              COALESCE(SUM(cr.amount), 0) AS total_amount
              ,
              COALESCE(SUM(COALESCE(pay.paid, 0)), 0) AS total_paid,
              COALESCE(SUM(cr.amount - COALESCE(pay.paid, 0)), 0) AS balance
             ${base}
             GROUP BY COALESCE(cu.uuid, cr.connected_party_uuid), COALESCE(cu.name, 'Customer')
             ORDER BY balance DESC`,
          ),
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            customerId: filters.customer_id,
            status: filters.status,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(
          `SELECT COUNT(*)::INT AS total
           FROM (
             SELECT COALESCE(cu.uuid, cr.connected_party_uuid) AS c
             ${base}
             GROUP BY COALESCE(cu.uuid, cr.connected_party_uuid)
           ) t`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            customerId: filters.customer_id,
            status: filters.status,
          },
        );

        const summary = await queryOne(
          `SELECT
             COALESCE(SUM(cr.amount), 0) AS total_amount,
             COALESCE(SUM(COALESCE(pay.paid, 0)), 0) AS total_paid,
             COALESCE(SUM(cr.amount - COALESCE(pay.paid, 0)), 0) AS balance,
             COUNT(*)::INT AS credits
           ${base}`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            customerId: filters.customer_id,
            status: filters.status,
          },
        );

        return {
          columns: [
            { key: 'customer', label: 'Customer' },
            { key: 'credits', label: 'Credits' },
            { key: 'balance', label: 'Outstanding balance' },
            { key: 'total_amount', label: 'Total credited' },
            { key: 'total_paid', label: 'Total paid' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: summary || {},
        };
      }

      case 'finance.cheques': {
        const { start, end } = dateRange(filters.start_date, filters.end_date);
        const branchFilter = filters.branch_id ? `AND ch.branch_id = :branchId` : '';
        const statusFilter = filters.status ? `AND ch.status = :status` : '';

        const base = `FROM cheques ch
          WHERE ch.business_id = :businessId
            AND ch.deleted_at IS NULL
            AND ch.issued_date BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
            ${branchFilter}
            ${statusFilter}`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              ch.uuid AS cheque_id,
              ch.status AS status,
              ch.amount AS amount,
              ch.due_date::DATE AS due_date,
              ch.cheque_no AS cheque_no,
              ch.bank_uuid AS bank_uuid,
              ch.reason AS reason
             ${base}
             ORDER BY ch.due_date ASC NULLS LAST`,
          ),
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            status: filters.status,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(`SELECT COUNT(*)::INT AS total ${base}`, {
          businessId,
          startDate: start,
          endDate: end,
          branchId: filters.branch_id,
          status: filters.status,
        });

        const summary = await queryOne(
          `SELECT
            COUNT(*)::INT AS cheques,
            COALESCE(SUM(ch.amount), 0) AS amount
           ${base}`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            status: filters.status,
          },
        );

        return {
          columns: [
            { key: 'cheque_no', label: 'Cheque #' },
            { key: 'bank_uuid', label: 'Bank uuid' },
            { key: 'status', label: 'Status' },
            { key: 'amount', label: 'Amount' },
            { key: 'due_date', label: 'Due date' },
            { key: 'reason', label: 'Reason' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: summary || {},
        };
      }

      case 'finance.bank_tx': {
        const { start, end } = dateRange(filters.start_date, filters.end_date);
        const branchFilter = filters.branch_id ? `AND bt.branch_id = :branchId` : '';
        const bankFilter = filters.bank_uuid ? `AND bt.bank_uuid = :bankUuid` : '';
        const directionFilter = filters.direction ? `AND bt.transaction_type = :direction` : '';

        const base = `FROM bank_transactions bt
          WHERE bt.business_id = :businessId
            AND bt.deleted_at IS NULL
            AND bt.created_at BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
            ${branchFilter}
            ${bankFilter}
            ${directionFilter}`;

        const rows = await queryRows(
          withPagination(
            `SELECT
              bt.created_at::TIMESTAMP AS date,
              bt.transaction_type AS direction,
              bt.amount AS amount,
              bt.reference_type AS reference_type,
              bt.reference_uuid AS reference_uuid,
              bt.reason AS reason
             ${base}
             ORDER BY bt.created_at DESC`,
          ),
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            bankUuid: filters.bank_uuid,
            direction: filters.direction,
            limit,
            offset,
          },
        );

        const totalRow = await queryOne(`SELECT COUNT(*)::INT AS total ${base}`, {
          businessId,
          startDate: start,
          endDate: end,
          branchId: filters.branch_id,
          bankUuid: filters.bank_uuid,
          direction: filters.direction,
        });

        const summary = await queryOne(
          `SELECT
             COALESCE(SUM(CASE WHEN bt.transaction_type = 'credit' THEN bt.amount ELSE 0 END), 0) AS total_in,
             COALESCE(SUM(CASE WHEN bt.transaction_type = 'debit'  THEN bt.amount ELSE 0 END), 0) AS total_out
           ${base}`,
          {
            businessId,
            startDate: start,
            endDate: end,
            branchId: filters.branch_id,
            bankUuid: filters.bank_uuid,
            direction: filters.direction,
          },
        );

        return {
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'direction', label: 'Direction' },
            { key: 'amount', label: 'Amount' },
            { key: 'reference_type', label: 'Reference type' },
            { key: 'reference_uuid', label: 'Reference uuid' },
            { key: 'reason', label: 'Reason' },
          ],
          rows,
          total: totalRow?.total || 0,
          summary: summary || {},
        };
      }

      default:
        throw ApiError.notFound('Report not implemented', 'REPORT_NOT_IMPLEMENTED');
    }
  },

  async runExport({ businessId, reportKey, filters, maxRows }) {
    // For exports we reuse preview but override pagination to pull up to maxRows.
    const preview = await this.runPreview({
      businessId,
      reportKey,
      filters,
      pagination: { limit: maxRows, offset: 0 },
    });
    return preview;
  },
};

module.exports = ReportsSql;
