const analyticsRepository = require('../repositories/analytics.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { sequelize } = require('../../../config/database');

const num = (v) => Number(v) || 0;
const money = (v) => Math.round(v * 100) / 100;

/**
 * Aggregates one UTC day of raw data for a business (optionally one branch).
 * Dates follow the incremental processor: an event belongs to the UTC date of
 * its timestamp (sold_at for sales, created_at for finance rows).
 */
async function fetchDayFigures(businessId, branchId, analyticsDate, transaction) {
  const replacements = { businessId, branchId: branchId || null, day: analyticsDate };
  const branchFilter = (alias) =>
    `(:branchId::uuid IS NULL OR ${alias}.branch_id = :branchId::uuid)`;
  const q = (sql) =>
    sequelize.query(sql, { replacements, transaction, type: sequelize.QueryTypes.SELECT });

  const [[sales], [items], [newCustomers], [expenses], [credit]] = await Promise.all([
    q(`
      SELECT COUNT(*)                                                         AS orders,
             COALESCE(SUM(s.total_amount), 0)                                 AS total_sales,
             COALESCE(SUM(s.total_amount) FILTER (WHERE s.payment_method = 'cash'), 0)   AS cash_sales,
             COALESCE(SUM(s.total_amount) FILTER (WHERE s.payment_method IN ('bank', 'cheque')), 0) AS card_sales,
             COALESCE(SUM(s.total_amount) FILTER (WHERE s.payment_method = 'credit'), 0) AS credit_sales,
             COUNT(DISTINCT s.customer_uuid)                                  AS distinct_customers
        FROM sales s
       WHERE s.business_id = :businessId AND ${branchFilter('s')}
         AND s.status = 'completed' AND s.deleted_at IS NULL
         AND (s.sold_at AT TIME ZONE 'UTC')::date = :day::date`),
    q(`
      SELECT COALESCE(SUM(qty), 0) AS items_sold, COALESCE(SUM(cost), 0) AS cogs
        FROM (
          SELECT si.quantity AS qty, si.quantity * COALESCE(cs.purchase_price, 0) AS cost
            FROM sales_items si
            JOIN sales s ON s.uuid = si.sales_uuid
            LEFT JOIN current_stocks cs ON cs.uuid = si.stock_uuid
           WHERE s.business_id = :businessId AND ${branchFilter('s')}
             AND s.status = 'completed' AND s.deleted_at IS NULL
             AND (s.sold_at AT TIME ZONE 'UTC')::date = :day::date
          UNION ALL
          SELECT n.quantity, n.quantity * n.cost_per_unit
            FROM non_stock_sale_items n
            JOIN sales s ON s.uuid = n.sales_uuid
           WHERE s.business_id = :businessId AND ${branchFilter('s')}
             AND s.status = 'completed' AND s.deleted_at IS NULL
             AND (s.sold_at AT TIME ZONE 'UTC')::date = :day::date
        ) lines`),
    q(`
      SELECT COUNT(*) AS new_customers
        FROM customers c
       WHERE c.business_id = :businessId AND ${branchFilter('c')}
         AND c.deleted_at IS NULL
         AND (c.created_at AT TIME ZONE 'UTC')::date = :day::date`),
    // Operating expenses: money out that is neither stock purchasing (COGS covers that,
    // including supplier cheques when they clear) nor a customer refund (returned sales
    // are already left out of revenue).
    q(`
      SELECT
        (SELECT COALESCE(SUM(ct.amount), 0) FROM cash_transactions ct
          WHERE ct.business_id = :businessId AND ${branchFilter('ct')} AND ct.deleted_at IS NULL
            AND ct.transaction_type = 'out' AND COALESCE(ct.connected_party_type, 'other') NOT IN ('supplier', 'customer')
            AND ct.reason NOT LIKE 'Refund for Return %'
            AND (ct.created_at AT TIME ZONE 'UTC')::date = :day::date)
        +
        (SELECT COALESCE(SUM(bt.amount), 0) FROM bank_transactions bt
          WHERE bt.business_id = :businessId AND ${branchFilter('bt')} AND bt.deleted_at IS NULL
            AND bt.transaction_type = 'debit' AND COALESCE(bt.reference_type, '') NOT IN ('purchase', 'sale', 'credit_payment', 'sales_return')
            AND NOT EXISTS (SELECT 1 FROM cheques ch
                             WHERE ch.uuid = bt.reference_uuid AND ch.reason LIKE 'Purchase payment%')
            AND (bt.created_at AT TIME ZONE 'UTC')::date = :day::date) AS operating_expenses,
        -- stock written off (expired or damaged) is lost at its cost, on the day it was approved
        (SELECT COALESCE(SUM(sa.total_loss_amount), 0) FROM stock_adjustments sa
          WHERE sa.business_id = :businessId AND ${branchFilter('sa')}
            AND sa.status = 'approved' AND sa.adjustment_type IN ('expired_disposal', 'damage_write_off')
            AND (sa.approved_at AT TIME ZONE 'UTC')::date = :day::date) AS stock_losses`),
    // Customer credit (receivables): given today, collected today, and still outstanding at the end of that day.
    q(`
      SELECT COALESCE(SUM(cr.amount) FILTER (WHERE (cr.created_at AT TIME ZONE 'UTC')::date = :day::date), 0) AS credit_given,
             COALESCE(SUM(cp.paid_today), 0)                                                        AS credit_collected,
             COALESCE(SUM(GREATEST(cr.amount - COALESCE(cp.paid_to_date, 0), 0))
                        FILTER (WHERE (cr.created_at AT TIME ZONE 'UTC')::date <= :day::date), 0)  AS outstanding
        FROM credits cr
        LEFT JOIN (
          SELECT credit_uuid,
                 SUM(amount) FILTER (WHERE (paid_at AT TIME ZONE 'UTC')::date <= :day::date) AS paid_to_date,
                 SUM(amount) FILTER (WHERE (paid_at AT TIME ZONE 'UTC')::date = :day::date) AS paid_today
            FROM credit_payments
           WHERE deleted_by IS NULL
           GROUP BY credit_uuid
        ) cp ON cp.credit_uuid = cr.uuid
       WHERE cr.business_id = :businessId AND ${branchFilter('cr')} AND cr.deleted_at IS NULL
         AND cr.credit_type = 'receivable'
         AND cr.connected_party_type = 'customer'`),
  ]);

  return { sales, items, newCustomers, expenses, credit };
}

class AnalyticsCalculator {
  /**
   * Complete absolute rebuild of one day from the raw sales, stock and finance
   * tables. Replaces the incremental figures for that day.
   */
  async buildAbsoluteDay(businessId, branchId, dateRaw, transaction) {
    if (!transaction)
      throw ApiError.internal('AnalyticsCalculator requires a transaction boundary.');

    const analyticsDate = new Date(dateRaw).toISOString().split('T')[0];

    await analyticsRepository.ensureRecordExists(businessId, branchId, analyticsDate, transaction);
    const lockedAnalytics = await analyticsRepository.findByUniqueKeyLock(
      businessId,
      branchId,
      analyticsDate,
      transaction,
    );

    if (lockedAnalytics.status === 'locked') {
      throw ApiError.badRequest(
        `Cannot recalculate absolute bounds. Day ${analyticsDate} is locked.`,
      );
    }

    const { sales, items, newCustomers, expenses, credit } = await fetchDayFigures(
      businessId,
      branchId,
      analyticsDate,
      transaction,
    );

    const totalSales = num(sales.total_sales);
    const orders = num(sales.orders);
    const grossProfit = totalSales - num(items.cogs);
    const operatingExpenses = num(expenses.operating_expenses);
    const stockLosses = num(expenses.stock_losses);

    const rebuiltData = {
      total_sales_amount: totalSales,
      total_orders_count: orders,
      total_items_sold: num(items.items_sold),
      average_order_value: orders > 0 ? money(totalSales / orders) : 0,
      cash_sales_amount: num(sales.cash_sales),
      card_sales_amount: num(sales.card_sales),
      credit_sales_amount: num(sales.credit_sales),
      total_customers_count: num(sales.distinct_customers),
      new_customers_count: num(newCustomers.new_customers),
      gross_profit_amount: money(grossProfit),
      net_profit_amount: money(grossProfit - operatingExpenses - stockLosses),
      total_credit_given: num(credit.credit_given),
      total_credit_collected: num(credit.credit_collected),
      outstanding_credit_amount: num(credit.outstanding),
      status: 'calculated',
      calculated_at: new Date(),
    };

    await analyticsRepository.fullOverwrite(lockedAnalytics.uuid, rebuiltData, transaction);

    logger.info(`Analytics rebuilt for ${analyticsDate} (business ${businessId})`);
    return rebuiltData;
  }
}

module.exports = new AnalyticsCalculator();
