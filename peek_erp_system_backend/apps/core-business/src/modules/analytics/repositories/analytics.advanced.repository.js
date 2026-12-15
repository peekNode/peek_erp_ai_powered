const { sequelize } = require('../../../models');
const { findPairs } = require('../../intelligence/suggestions/pairs');
const { QueryTypes } = require('sequelize');

// Hours and weekdays are shown in shop time; timestamps are stored in UTC
const SHOP_TIMEZONE = /^[A-Za-z_]+(\/[A-Za-z_]+)*$/.test(process.env.SHOP_TIMEZONE || '')
  ? process.env.SHOP_TIMEZONE
  : 'Asia/Colombo';

/**
 * Advanced analytics repository using optimised raw SQL for complex aggregations.
 * All queries are scoped to a single business_id for data isolation.
 * `branchId` may be one branch uuid or an array of them; empty means every branch, so
 * callers with a limited branch scope must always pass it.
 */
class AnalyticsAdvancedRepository {
  // ─── Helpers ─────────────────────────────────────────────────────────────────

  _dateRange(startDate, endDate) {
    const now = new Date();
    const end = endDate ? new Date(endDate) : now;
    const start = startDate
      ? new Date(startDate)
      : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return {
      startDate: start.toISOString().split('T')[0],
      endDate: end.toISOString().split('T')[0],
    };
  }

  // ─── Sales Analysis ────────────────────────────────────────────────────────

  async getSalesTrend(businessId, { startDate, endDate, branchId, groupBy = 'day' }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);

    const truncMap = { day: 'day', week: 'week', month: 'month' };
    const trunc = truncMap[groupBy] || 'day';

    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    const rows = await sequelize.query(
      `SELECT
         DATE_TRUNC(:trunc, s.sold_at)::DATE      AS date,
         COALESCE(SUM(s.total_amount), 0)         AS revenue,
         COALESCE(SUM(s.total_discount), 0)       AS discounts,
         COUNT(*)::INT                             AS orders,
         COUNT(DISTINCT s.customer_uuid)::INT      AS unique_customers,
         COALESCE(AVG(s.total_amount), 0)         AS avg_order_value
       FROM sales s
       WHERE s.business_id   = :businessId
         AND s.status        = 'completed'
         AND s.deleted_at    IS NULL
         AND s.sold_at       BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY DATE_TRUNC(:trunc, s.sold_at)
       ORDER BY date ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId, trunc },
      },
    );

    return rows;
  }

  async getCategoryBreakdown(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         c.uuid                                           AS category_id,
         c.name                                           AS category,
         COALESCE(SUM(si.quantity * si.selling_price), 0) AS revenue,
         COALESCE(SUM(si.quantity), 0)                    AS quantity_sold,
         COUNT(DISTINCT s.uuid)::INT                      AS order_count
       FROM sales s
       JOIN sales_items si  ON si.sales_uuid   = s.uuid
       JOIN products    p   ON p.uuid          = si.product_uuid  AND p.deleted_at IS NULL
       JOIN categories  c   ON c.uuid          = p.category_uuid  AND c.deleted_at IS NULL
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.deleted_at  IS NULL
         AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY c.uuid, c.name
       ORDER BY revenue DESC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  async getTopProducts(businessId, { startDate, endDate, branchId, limit = 10 }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         p.uuid                                           AS product_id,
         p.name,
         p.sku,
         c.name                                           AS category,
         COALESCE(SUM(si.quantity), 0)                   AS quantity_sold,
         COALESCE(SUM(si.quantity * si.selling_price), 0) AS revenue,
         COALESCE(AVG(si.selling_price), 0)              AS avg_price,
         COALESCE(SUM(si.discount_per_unit * si.quantity), 0) AS total_discount
       FROM sales_items si
       JOIN sales    s  ON s.uuid         = si.sales_uuid   AND s.deleted_at IS NULL
       JOIN products p  ON p.uuid         = si.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid   = p.category_uuid AND c.deleted_at IS NULL
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY p.uuid, p.name, p.sku, c.name
       ORDER BY revenue DESC
       LIMIT :limit`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId, limit },
      },
    );
  }

  async getSlowMovers(businessId, { branchId, days = 30, limit = 10 }) {
    const branchFilter = branchId ? `AND cs.branch_id IN (:branchId)` : '';
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    return sequelize.query(
      `SELECT
         p.uuid                                        AS product_id,
         p.name,
         p.sku,
         c.name                                        AS category,
         COALESCE(SUM(cs.available_quantity), 0)       AS stock_qty,
         COALESCE(AVG(cs.selling_price), 0)            AS selling_price,
         COALESCE(AVG(cs.purchase_price), 0)           AS purchase_price,
         COALESCE(sold.qty, 0)                         AS qty_sold_in_period,
         COALESCE(sold.revenue, 0)                     AS revenue_in_period
       FROM current_stocks cs
       JOIN products p   ON p.uuid  = cs.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid = p.category_uuid AND c.deleted_at IS NULL
       LEFT JOIN (
         SELECT si.product_uuid,
                SUM(si.quantity)                    AS qty,
                SUM(si.quantity * si.selling_price) AS revenue
         FROM sales_items si
         JOIN sales s ON s.uuid = si.sales_uuid
         WHERE s.business_id = :businessId
           AND s.status      = 'completed'
           AND s.deleted_at  IS NULL
           AND s.sold_at     >= :cutoff
           ${branchId ? 'AND s.branch_id IN (:branchId)' : ''}
         GROUP BY si.product_uuid
       ) sold ON sold.product_uuid = p.uuid
       WHERE cs.business_id       = :businessId
         AND cs.available_quantity > 0
         ${branchFilter}
       GROUP BY p.uuid, p.name, p.sku, c.name, sold.qty, sold.revenue
       ORDER BY COALESCE(sold.qty, 0) ASC, SUM(cs.available_quantity) DESC
       LIMIT :limit`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, branchId, cutoff, limit },
      },
    );
  }

  // ─── Inventory Analysis ───────────────────────────────────────────────────

  async getStockLevels(businessId, { branchId }) {
    const branchFilter = branchId ? `AND cs.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         p.uuid                                           AS product_id,
         p.name,
         p.sku,
         p.low_stock_threshold,
         c.name                                           AS category,
         COALESCE(SUM(cs.available_quantity), 0)          AS available_quantity,
         COALESCE(AVG(cs.purchase_price), 0)              AS purchase_price,
         COALESCE(AVG(cs.selling_price), 0)               AS selling_price,
         MIN(cs.expiry_date)                              AS expiry_date,
         CASE
           WHEN SUM(cs.available_quantity) = 0                               THEN 'out_of_stock'
           WHEN SUM(cs.available_quantity) <= p.low_stock_threshold          THEN 'low_stock'
           WHEN SUM(cs.available_quantity) > p.low_stock_threshold * 5       THEN 'overstock'
           ELSE 'optimal'
         END                                              AS stock_status
       FROM current_stocks cs
       JOIN products    p ON p.uuid  = cs.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid = p.category_uuid AND c.deleted_at IS NULL
       WHERE cs.business_id = :businessId
         ${branchFilter}
       GROUP BY p.uuid, p.name, p.sku, p.low_stock_threshold, c.name
       ORDER BY SUM(cs.available_quantity) ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, branchId },
      },
    );
  }

  async getStockSummary(businessId, { branchId }) {
    const branchFilter = branchId ? `AND cs.branch_id IN (:branchId)` : '';

    const [summary] = await sequelize.query(
      `WITH product_stock AS (
         SELECT
           cs.product_uuid,
           SUM(cs.available_quantity)                        AS total_qty,
           SUM(cs.available_quantity * cs.purchase_price)   AS stock_value,
           p.low_stock_threshold
         FROM current_stocks cs
         JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
         WHERE cs.business_id = :businessId
           ${branchFilter}
         GROUP BY cs.product_uuid, p.low_stock_threshold
       )
       SELECT
         COUNT(*)::INT                                                                        AS total_products,
         COUNT(CASE WHEN total_qty = 0                                              THEN 1 END)::INT AS out_of_stock,
         COUNT(CASE WHEN total_qty > 0 AND total_qty <= low_stock_threshold         THEN 1 END)::INT AS low_stock,
         COUNT(CASE WHEN total_qty > low_stock_threshold
                     AND total_qty <= low_stock_threshold * 5                       THEN 1 END)::INT AS optimal,
         COUNT(CASE WHEN total_qty > low_stock_threshold * 5                        THEN 1 END)::INT AS overstock,
         COALESCE(SUM(stock_value), 0)                                                       AS total_inventory_value
       FROM product_stock`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, branchId },
      },
    );

    return summary;
  }

  async getBusinessCurrency(businessId) {
    try {
      const [row] = await sequelize.query(
        `SELECT default_currency FROM business WHERE uuid = :businessId AND deleted_at IS NULL LIMIT 1`,
        {
          type: QueryTypes.SELECT,
          replacements: { businessId },
        },
      );
      return row?.default_currency ?? 'LKR';
    } catch {
      // business table lives in core-system DB; fall back to default
      return 'LKR';
    }
  }

  async getDeadStock(businessId, { branchId, days = 60, limit = 20 }) {
    const branchFilter = branchId ? `AND cs.branch_id IN (:branchId)` : '';
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    return sequelize.query(
      `SELECT
         p.uuid                                                    AS product_id,
         p.name,
         p.sku,
         c.name                                                    AS category,
         COALESCE(SUM(cs.available_quantity), 0)                   AS available_quantity,
         COALESCE(SUM(cs.available_quantity * cs.purchase_price), 0) AS locked_value,
         last_sale.last_sold_at
       FROM current_stocks cs
       JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid = p.category_uuid AND c.deleted_at IS NULL
       LEFT JOIN (
         SELECT si.product_uuid, MAX(s.sold_at) AS last_sold_at
         FROM sales_items si
         JOIN sales s ON s.uuid = si.sales_uuid
         WHERE s.business_id = :businessId
           AND s.status      = 'completed'
           AND s.deleted_at  IS NULL
           ${branchId ? 'AND s.branch_id IN (:branchId)' : ''}
         GROUP BY si.product_uuid
       ) last_sale ON last_sale.product_uuid = p.uuid
       WHERE cs.business_id       = :businessId
         AND cs.available_quantity > 0
         AND (last_sale.last_sold_at IS NULL OR last_sale.last_sold_at < :cutoff)
         ${branchFilter}
       GROUP BY p.uuid, p.name, p.sku, c.name, last_sale.last_sold_at
       ORDER BY SUM(cs.available_quantity * cs.purchase_price) DESC
       LIMIT :limit`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, branchId, cutoff, limit },
      },
    );
  }

  async getStockTurnover(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);

    return sequelize.query(
      `WITH sold AS (
         SELECT p.category_uuid,
                SUM(si.quantity)                                    AS units_sold,
                SUM(si.quantity * COALESCE(cs.purchase_price, 0))   AS cogs
           FROM sales_items si
           JOIN sales    s ON s.uuid = si.sales_uuid   AND s.deleted_at IS NULL
           JOIN products p ON p.uuid = si.product_uuid AND p.deleted_at IS NULL
           LEFT JOIN current_stocks cs ON cs.uuid = si.stock_uuid
          WHERE s.business_id = :businessId
            AND s.status      = 'completed'
            AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
            ${branchId ? 'AND s.branch_id IN (:branchId)' : ''}
          GROUP BY p.category_uuid
       ), stock AS (
         SELECT p.category_uuid, SUM(cs.available_quantity) AS on_hand
           FROM current_stocks cs
           JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
          WHERE cs.business_id = :businessId
            ${branchId ? 'AND cs.branch_id IN (:branchId)' : ''}
          GROUP BY p.category_uuid
       )
       SELECT c.name                        AS category,
              sold.units_sold,
              sold.cogs,
              COALESCE(stock.on_hand, 0)    AS avg_stock,
              COALESCE(ROUND((sold.units_sold / NULLIF(stock.on_hand, 0))::NUMERIC, 2), 0) AS turnover_rate
         FROM sold
         LEFT JOIN stock        ON stock.category_uuid = sold.category_uuid
         LEFT JOIN categories c ON c.uuid = sold.category_uuid AND c.deleted_at IS NULL
        ORDER BY turnover_rate DESC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  async getExpiryAlerts(businessId, { branchId, withinDays = 30 }) {
    const branchFilter = branchId ? `AND cs.branch_id IN (:branchId)` : '';
    const futureDate = new Date(Date.now() + withinDays * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    return sequelize.query(
      `SELECT
         p.uuid                                                    AS product_id,
         p.name,
         p.sku,
         c.name                                                    AS category,
         COALESCE(SUM(cs.available_quantity), 0)                   AS available_quantity,
         COALESCE(AVG(cs.selling_price), 0)                        AS selling_price,
         MIN(cs.expiry_date)                                       AS expiry_date,
         (MIN(cs.expiry_date) - CURRENT_DATE)::INT                 AS days_to_expiry,
         COALESCE(SUM(cs.available_quantity * cs.purchase_price), 0) AS at_risk_value
       FROM current_stocks cs
       JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid = p.category_uuid AND c.deleted_at IS NULL
       WHERE cs.business_id      = :businessId
         AND cs.expiry_date      IS NOT NULL
         AND cs.expiry_date      <= :futureDate
         AND cs.available_quantity > 0
         ${branchFilter}
       GROUP BY p.uuid, p.name, p.sku, c.name
       ORDER BY MIN(cs.expiry_date) ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, branchId, futureDate },
      },
    );
  }

  // ─── Customer Analysis ────────────────────────────────────────────────────

  async getCustomerSegmentation(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         DATE_TRUNC('week', s.sold_at)::DATE AS week,
         COUNT(DISTINCT s.customer_uuid)::INT AS unique_customers,
         COUNT(DISTINCT CASE WHEN c.created_at >= :startDate THEN s.customer_uuid END)::INT AS new_customers,
         COUNT(DISTINCT CASE WHEN c.created_at <  :startDate THEN s.customer_uuid END)::INT AS returning_customers
       FROM sales s
       LEFT JOIN customers c ON c.uuid = s.customer_uuid AND c.deleted_at IS NULL
       WHERE s.business_id  = :businessId
         AND s.status       = 'completed'
         AND s.deleted_at   IS NULL
         AND s.sold_at      BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         AND s.customer_uuid IS NOT NULL
         ${branchFilter}
       GROUP BY DATE_TRUNC('week', s.sold_at)
       ORDER BY week ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  async getPeakHours(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         EXTRACT(DOW FROM sold_at AT TIME ZONE '${SHOP_TIMEZONE}')::INT        AS day_of_week,
         EXTRACT(HOUR FROM sold_at AT TIME ZONE '${SHOP_TIMEZONE}')::INT        AS hour,
         COUNT(*)::INT                          AS transaction_count,
         COALESCE(SUM(total_amount), 0)         AS revenue,
         COALESCE(AVG(total_amount), 0)         AS avg_transaction
       FROM sales
       WHERE business_id = :businessId
         AND status      = 'completed'
         AND deleted_at  IS NULL
         AND sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY EXTRACT(DOW FROM sold_at AT TIME ZONE '${SHOP_TIMEZONE}'), EXTRACT(HOUR FROM sold_at AT TIME ZONE '${SHOP_TIMEZONE}')
       ORDER BY day_of_week, hour`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  async getCustomerSummary(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    const [summary] = await sequelize.query(
      `SELECT
         COUNT(DISTINCT s.customer_uuid)::INT                                    AS total_customers,
         COUNT(DISTINCT CASE WHEN c.created_at >= :startDate THEN s.customer_uuid END)::INT AS new_customers,
         COALESCE(AVG(s.total_amount), 0)                                        AS avg_basket_value,
         COALESCE(SUM(s.total_amount) / NULLIF(COUNT(DISTINCT s.customer_uuid), 0), 0) AS revenue_per_customer,
         COUNT(*)::INT                                                            AS total_transactions
       FROM sales s
       LEFT JOIN customers c ON c.uuid = s.customer_uuid AND c.deleted_at IS NULL
       WHERE s.business_id  = :businessId
         AND s.status       = 'completed'
         AND s.deleted_at   IS NULL
         AND s.sold_at      BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );

    return summary;
  }

  async getTopCustomers(businessId, { startDate, endDate, branchId, limit = 10 }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         c.uuid                                               AS customer_id,
         c.name,
         c.phone,
         COUNT(*)::INT                                        AS visit_count,
         COALESCE(SUM(s.total_amount), 0)                    AS total_spend,
         COALESCE(AVG(s.total_amount), 0)                    AS avg_basket
       FROM sales s
       JOIN customers c ON c.uuid = s.customer_uuid AND c.deleted_at IS NULL
       WHERE s.business_id   = :businessId
         AND s.status        = 'completed'
         AND s.deleted_at    IS NULL
         AND s.sold_at       BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY c.uuid, c.name, c.phone
       ORDER BY total_spend DESC
       LIMIT :limit`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId, limit },
      },
    );
  }

  // ─── Profit & Margin Analysis ─────────────────────────────────────────────

  async getProfitByCategory(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         c.uuid                                                        AS category_id,
         c.name                                                        AS category,
         COALESCE(SUM(si.quantity * si.selling_price), 0)             AS revenue,
         COALESCE(SUM(si.quantity * cs.purchase_price), 0)            AS cogs,
         COALESCE(SUM(si.quantity * si.selling_price)
                - SUM(si.quantity * cs.purchase_price), 0)            AS gross_profit,
         CASE WHEN SUM(si.quantity * si.selling_price) > 0
              THEN ROUND(((SUM(si.quantity * si.selling_price) - SUM(si.quantity * cs.purchase_price))
                         / NULLIF(SUM(si.quantity * si.selling_price), 0) * 100)::NUMERIC, 2)
              ELSE 0
         END                                                           AS margin_pct
       FROM sales_items si
       JOIN sales      s  ON s.uuid         = si.sales_uuid   AND s.deleted_at IS NULL
       JOIN products   p  ON p.uuid         = si.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid     = p.category_uuid AND c.deleted_at IS NULL
       LEFT JOIN current_stocks cs ON cs.uuid = si.stock_uuid -- the batch sold, not every batch
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY c.uuid, c.name
       ORDER BY gross_profit DESC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  async getProfitByProduct(businessId, { startDate, endDate, branchId, limit = 15 }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         p.uuid                                                        AS product_id,
         p.name,
         p.sku,
         c.name                                                        AS category,
         COALESCE(SUM(si.quantity * si.selling_price), 0)             AS revenue,
         COALESCE(SUM(si.quantity * cs.purchase_price), 0)            AS cogs,
         COALESCE(SUM(si.quantity * si.selling_price)
                - SUM(si.quantity * cs.purchase_price), 0)            AS gross_profit,
         CASE WHEN SUM(si.quantity * si.selling_price) > 0
              THEN ROUND(((SUM(si.quantity * si.selling_price) - SUM(si.quantity * cs.purchase_price))
                         / NULLIF(SUM(si.quantity * si.selling_price), 0) * 100)::NUMERIC, 2)
              ELSE 0
         END                                                           AS margin_pct,
         COALESCE(SUM(si.quantity), 0)                                AS qty_sold
       FROM sales_items si
       JOIN sales      s  ON s.uuid         = si.sales_uuid   AND s.deleted_at IS NULL
       JOIN products   p  ON p.uuid         = si.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid     = p.category_uuid AND c.deleted_at IS NULL
       LEFT JOIN current_stocks cs ON cs.uuid = si.stock_uuid -- the batch sold, not every batch
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY p.uuid, p.name, p.sku, c.name
       ORDER BY gross_profit DESC
       LIMIT :limit`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId, limit },
      },
    );
  }

  async getRevenueProfitTrend(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         DATE_TRUNC('day', s.sold_at)::DATE                          AS date,
         COALESCE(SUM(si.quantity * si.selling_price), 0)            AS revenue,
         COALESCE(SUM(si.quantity * cs.purchase_price), 0)           AS cogs,
         COALESCE(SUM(si.quantity * si.selling_price)
                - SUM(si.quantity * cs.purchase_price), 0)           AS gross_profit
       FROM sales_items si
       JOIN sales      s  ON s.uuid         = si.sales_uuid   AND s.deleted_at IS NULL
       LEFT JOIN current_stocks cs ON cs.uuid = si.stock_uuid -- the batch sold, not every batch
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY DATE_TRUNC('day', s.sold_at)
       ORDER BY date ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  // ─── Supplier / Purchase Analysis ────────────────────────────────────────

  async getSupplierPerformance(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);

    return sequelize.query(
      `SELECT
         sup.uuid                                    AS supplier_id,
         sup.name,
         sup.status,
         COUNT(DISTINCT pur.uuid)::INT               AS order_count,
         COALESCE(SUM(pur.total_amount), 0)          AS total_purchased,
         COALESCE(AVG(pur.total_amount), 0)          AS avg_order_value,
         COALESCE(SUM(pur.total_discount), 0)        AS total_discount
       FROM suppliers sup
       LEFT JOIN purchases pur ON pur.supplier_uuid = sup.uuid
         AND pur.status     IN ('received', 'ordered')
         AND pur.deleted_at IS NULL
         AND pur.purchased_at BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchId ? 'AND pur.branch_id IN (:branchId)' : ''}
       WHERE sup.business_id = :businessId
         AND sup.deleted_at  IS NULL
       GROUP BY sup.uuid, sup.name, sup.status
       ORDER BY total_purchased DESC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  async getPurchaseTrend(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);

    return sequelize.query(
      `SELECT
         DATE_TRUNC('day', purchased_at)::DATE    AS date,
         COALESCE(SUM(total_amount), 0)           AS total_cost,
         COUNT(*)::INT                            AS order_count,
         COALESCE(SUM(total_discount), 0)         AS total_discount
       FROM purchases
       WHERE business_id  = :businessId
         AND status       IN ('received', 'ordered')
         AND deleted_at   IS NULL
         AND purchased_at BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchId ? 'AND branch_id IN (:branchId)' : ''}
       GROUP BY DATE_TRUNC('day', purchased_at)
       ORDER BY date ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  // ─── Basket / Association Analysis ───────────────────────────────────────

  /** Strongest real connections first, not the most popular products. See suggestions/pairs.js. */
  async getBasketPairs(businessId, { startDate, endDate, branchId, limit = 20 }) {
    const { startDate: from, endDate: to } = this._dateRange(startDate, endDate);
    const { pairs } = await findPairs(businessId, {
      from, to, branchIds: branchId ? [branchId].flat() : null,
      minPart: 0.002, // at least 2 of 1,000 bills: worth a shelf or an offer
    });
    return pairs.slice(0, limit).map((p) => {
      // Read it from the rarer product: "of 100 who buy wipes, 30 also buy diapers"
      const [x, y] = p.bills_a <= p.bills_b ? ['a', 'b'] : ['b', 'a'];
      return {
        product_1: p[`name_${x}`],
        product_2: p[`name_${y}`],
        product_1_id: p[x],
        product_2_id: p[y],
        frequency: p.together,
        share_pct: Math.round((p.together / p[`bills_${x}`]) * 1000) / 10,
        support_pct: Math.round((p.together / p.bills) * 10000) / 100,
        lift: Math.round(p.lift * 10) / 10,
      };
    });
  }

  /** Present margin per product: what is left of the selling price after the cost, in percent. */
  async getMargins(businessId, productIds) {
    if (!productIds.length) return new Map();
    const rows = await sequelize.query(
      `SELECT DISTINCT ON (product_uuid) product_uuid AS id,
              ROUND((selling_price - purchase_price) / NULLIF(selling_price, 0) * 100, 1)::FLOAT AS margin
         FROM current_stocks
        WHERE business_id = :businessId AND product_uuid IN (:productIds) AND purchase_price > 0
        ORDER BY product_uuid, created_at DESC`,
      { type: QueryTypes.SELECT, replacements: { businessId, productIds } },
    );
    return new Map(rows.map((r) => [r.id, r.margin]));
  }

  /** Products added at the till from the suggestion box. */
  async getSuggestionResults(businessId, { startDate, endDate, branchId }) {
    const { startDate: from, endDate: to } = this._dateRange(startDate, endDate);
    const { resultTotals } = require('../../intelligence/suggestions/repository');
    const none = '00000000-0000-0000-0000-000000000000';
    return resultTotals({ businessId, userId: none }, { from, to, branchIds: branchId ? [branchId].flat() : null });
  }

  async getCategoryPairs(businessId, { startDate, endDate, branchId, limit = 15 }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         c1.name            AS category_1,
         c2.name            AS category_2,
         COUNT(*)::INT      AS frequency
       FROM sales_items si1
       JOIN sales_items si2 ON si1.sales_uuid = si2.sales_uuid
       JOIN sales      s   ON s.uuid  = si1.sales_uuid AND s.deleted_at IS NULL
       JOIN products   p1  ON p1.uuid = si1.product_uuid AND p1.deleted_at IS NULL
       JOIN products   p2  ON p2.uuid = si2.product_uuid AND p2.deleted_at IS NULL
       JOIN categories c1  ON c1.uuid = p1.category_uuid AND c1.deleted_at IS NULL
       JOIN categories c2  ON c2.uuid = p2.category_uuid AND c2.deleted_at IS NULL
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         AND c1.uuid       < c2.uuid
         ${branchFilter}
       GROUP BY c1.name, c2.name
       ORDER BY frequency DESC
       LIMIT :limit`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId, limit },
      },
    );
  }

  // ─── Transaction Analysis ─────────────────────────────────────────────────

  async getTransactionMetrics(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    const [summary] = await sequelize.query(
      `SELECT
         COUNT(*)::INT                                                    AS total_transactions,
         COALESCE(AVG(s.total_amount), 0)                                AS avg_transaction_value,
         COALESCE(MAX(s.total_amount), 0)                                AS max_transaction,
         COALESCE(MIN(CASE WHEN s.total_amount > 0 THEN s.total_amount END), 0) AS min_transaction,
         COALESCE(SUM(s.total_amount), 0)                                AS total_revenue,
         COALESCE(SUM(s.total_discount), 0)                              AS total_discounts,
         COALESCE(AVG(item_counts.item_count), 0)                        AS avg_items_per_tx
       FROM sales s
       LEFT JOIN (
         SELECT sales_uuid, COUNT(*)::INT AS item_count
         FROM sales_items GROUP BY sales_uuid
       ) item_counts ON item_counts.sales_uuid = s.uuid
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.deleted_at  IS NULL
         AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );

    return summary;
  }

  async getPaymentMethodBreakdown(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         methods.method,
         methods.count,
         methods.revenue,
         ROUND((methods.count::NUMERIC / NULLIF(totals.total_count, 0) * 100)::NUMERIC, 2) AS pct
       FROM (
         SELECT
           COALESCE(payment_method::TEXT, 'unspecified') AS method,
           COUNT(*)::INT                                  AS count,
           COALESCE(SUM(total_amount), 0)                 AS revenue
         FROM sales
         WHERE business_id = :businessId
           AND status      = 'completed'
           AND deleted_at  IS NULL
           AND sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
           ${branchFilter}
         GROUP BY payment_method
       ) methods
       CROSS JOIN (
         SELECT COUNT(*)::INT AS total_count
         FROM sales
         WHERE business_id = :businessId
           AND status      = 'completed'
           AND deleted_at  IS NULL
           AND sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
           ${branchFilter}
       ) totals
       ORDER BY methods.revenue DESC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  async getTransactionTrend(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         DATE_TRUNC('day', s.sold_at)::DATE        AS date,
         COUNT(*)::INT                              AS transactions,
         COALESCE(SUM(s.total_amount), 0)           AS revenue,
         COALESCE(AVG(item_counts.item_count), 0)   AS avg_items
       FROM sales s
       LEFT JOIN (
         SELECT sales_uuid, COUNT(*)::INT AS item_count
         FROM sales_items GROUP BY sales_uuid
       ) item_counts ON item_counts.sales_uuid = s.uuid
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.deleted_at  IS NULL
         AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY DATE_TRUNC('day', s.sold_at)
       ORDER BY date ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  // ─── Promotion / Discount Analysis ───────────────────────────────────────

  async getDiscountAnalysis(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         DATE_TRUNC('day', sold_at)::DATE          AS date,
         COUNT(*)::INT                              AS total_transactions,
         COUNT(CASE WHEN total_discount > 0 THEN 1 END)::INT AS discounted_transactions,
         COALESCE(SUM(total_amount), 0)             AS revenue,
         COALESCE(SUM(total_discount), 0)           AS total_discounts,
         COALESCE(AVG(CASE WHEN total_discount > 0 THEN total_discount END), 0) AS avg_discount
       FROM sales
       WHERE business_id = :businessId
         AND status      = 'completed'
         AND deleted_at  IS NULL
         AND sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY DATE_TRUNC('day', sold_at)
       ORDER BY date ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  async getDiscountSummary(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND branch_id IN (:branchId)` : '';

    const [summary] = await sequelize.query(
      `SELECT
         COUNT(*)::INT                                            AS total_transactions,
         COUNT(CASE WHEN total_discount > 0 THEN 1 END)::INT     AS discounted_count,
         COALESCE(SUM(total_amount + total_discount), 0)         AS gross_revenue,
         COALESCE(SUM(total_amount), 0)                          AS net_revenue,
         COALESCE(SUM(total_discount), 0)                        AS total_discounts,
         ROUND((SUM(total_discount)::NUMERIC /
                NULLIF(SUM(total_amount + total_discount), 0) * 100)::NUMERIC, 2) AS discount_rate_pct,
         COALESCE(AVG(CASE WHEN total_discount > 0 THEN total_discount END), 0)  AS avg_discount_per_tx
       FROM sales
       WHERE business_id = :businessId
         AND status      = 'completed'
         AND deleted_at  IS NULL
         AND sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );

    return summary;
  }

  // ─── Demand Forecast ──────────────────────────────────────────────────────

  async getDemandHistory(businessId, { productId, branchId, days = 90 }) {
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const productFilter = productId ? `AND si.product_uuid = :productId` : '';
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         DATE_TRUNC('day', s.sold_at)::DATE   AS date,
         si.product_uuid                       AS product_id,
         p.name                                AS product_name,
         COALESCE(SUM(si.quantity), 0)         AS quantity_sold
       FROM sales_items si
       JOIN sales    s ON s.uuid = si.sales_uuid AND s.deleted_at IS NULL
       JOIN products p ON p.uuid = si.product_uuid AND p.deleted_at IS NULL
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.sold_at     >= :startDate
         ${productFilter}
         ${branchFilter}
       GROUP BY DATE_TRUNC('day', s.sold_at), si.product_uuid, p.name
       ORDER BY date ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, productId, branchId, startDate },
      },
    );
  }

  async getForecastBase(businessId, { branchId }) {
    const startDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         daily.product_uuid              AS product_id,
         p.name                          AS product_name,
         c.name                          AS category,
         COALESCE(AVG(daily.qty), 0)     AS avg_daily_qty,
         COALESCE(MAX(daily.qty), 0)     AS max_daily_qty,
         COALESCE(MIN(daily.qty), 0)     AS min_daily_qty,
         COUNT(daily.d)::INT             AS days_with_sales
       FROM (
         SELECT si.product_uuid,
                DATE_TRUNC('day', s.sold_at)::DATE AS d,
                SUM(si.quantity)                    AS qty
         FROM sales_items si
         JOIN sales s ON s.uuid = si.sales_uuid AND s.deleted_at IS NULL
         WHERE s.business_id = :businessId
           AND s.status      = 'completed'
           AND s.sold_at     >= :startDate
           ${branchFilter}
         GROUP BY si.product_uuid, DATE_TRUNC('day', s.sold_at)
       ) daily
       JOIN products   p ON p.uuid  = daily.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid = p.category_uuid AND c.deleted_at IS NULL
       GROUP BY daily.product_uuid, p.name, c.name
       ORDER BY AVG(daily.qty) DESC
       LIMIT 30`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, branchId, startDate },
      },
    );
  }

  // ─── Time-Based Analysis ─────────────────────────────────────────────────

  async getDailySalesByHour(businessId, { startDate, endDate, branchId }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         EXTRACT(HOUR FROM sold_at AT TIME ZONE '${SHOP_TIMEZONE}')::INT        AS hour,
         COUNT(*)::INT                          AS transactions,
         COALESCE(SUM(total_amount), 0)         AS revenue,
         COALESCE(AVG(total_amount), 0)         AS avg_value
       FROM sales
       WHERE business_id = :businessId
         AND status      = 'completed'
         AND deleted_at  IS NULL
         AND sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY EXTRACT(HOUR FROM sold_at AT TIME ZONE '${SHOP_TIMEZONE}')
       ORDER BY hour`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId },
      },
    );
  }

  async getSeasonalTrend(businessId, { branchId }) {
    const startDate = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const branchFilter = branchId ? `AND branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         TO_CHAR(DATE_TRUNC('month', sold_at), 'YYYY-MM') AS month,
         EXTRACT(MONTH FROM sold_at)::INT                  AS month_num,
         TO_CHAR(sold_at, 'Mon')                           AS month_label,
         COUNT(*)::INT                                     AS transactions,
         COALESCE(SUM(total_amount), 0)                    AS revenue,
         COALESCE(AVG(total_amount), 0)                    AS avg_transaction
       FROM sales
       WHERE business_id = :businessId
         AND status      = 'completed'
         AND deleted_at  IS NULL
         AND sold_at     >= :startDate
         ${branchFilter}
       GROUP BY DATE_TRUNC('month', sold_at), EXTRACT(MONTH FROM sold_at), TO_CHAR(sold_at, 'Mon')
       ORDER BY month ASC`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, branchId, startDate },
      },
    );
  }

  // ─── Pricing Analysis ────────────────────────────────────────────────────

  async getPriceSalesCorrelation(businessId, { startDate, endDate, branchId, limit = 20 }) {
    const { startDate: sd, endDate: ed } = this._dateRange(startDate, endDate);
    const branchFilter = branchId ? `AND s.branch_id IN (:branchId)` : '';

    return sequelize.query(
      `SELECT
         p.uuid                                           AS product_id,
         p.name,
         c.name                                           AS category,
         COALESCE(AVG(si.selling_price), 0)               AS avg_selling_price,
         COALESCE(AVG(cs.purchase_price), 0)              AS avg_purchase_price,
         COALESCE(SUM(si.quantity), 0)                    AS units_sold,
         COALESCE(SUM(si.quantity * si.selling_price), 0) AS revenue,
         CASE WHEN AVG(cs.purchase_price) > 0
              THEN ROUND(((AVG(si.selling_price) - AVG(cs.purchase_price))
                          / AVG(cs.purchase_price) * 100)::NUMERIC, 2)
              ELSE 0
         END                                              AS markup_pct
       FROM sales_items si
       JOIN sales      s  ON s.uuid         = si.sales_uuid   AND s.deleted_at IS NULL
       JOIN products   p  ON p.uuid         = si.product_uuid AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.uuid     = p.category_uuid AND c.deleted_at IS NULL
       LEFT JOIN current_stocks cs ON cs.uuid = si.stock_uuid -- the batch sold, not every batch
       WHERE s.business_id = :businessId
         AND s.status      = 'completed'
         AND s.sold_at     BETWEEN :startDate AND :endDate::DATE + INTERVAL '1 day'
         ${branchFilter}
       GROUP BY p.uuid, p.name, c.name
       ORDER BY revenue DESC
       LIMIT :limit`,
      {
        type: QueryTypes.SELECT,
        replacements: { businessId, startDate: sd, endDate: ed, branchId, limit },
      },
    );
  }
}

module.exports = new AnalyticsAdvancedRepository();
