const { DailyAnalytics, sequelize } = require('../../../models');

class AnalyticsRepository {
  /**
   * Safe FindOrCreate ensuring a row exists cleanly before locks hit.
   * If it already exists, pulls standard generic info.
   */
  async ensureRecordExists(businessId, branchId, analyticsDate, transaction) {
    const whereClause = {
      business_id: businessId,
      analytics_date: analyticsDate,
    };
    if (branchId) whereClause.branch_id = branchId;
    else whereClause.branch_id = null; // Enforce null mapping for unique constraint

    const [record] = await DailyAnalytics.findOrCreate({
      where: whereClause,
      defaults: {
        business_id: businessId,
        branch_id: branchId || null,
        analytics_date: analyticsDate,
        status: 'calculated', // Default status on auto-initialization via Processor
      },
      transaction,
    });

    return record;
  }

  async findByUniqueKeyLock(businessId, branchId, analyticsDate, transaction) {
    const whereClause = {
      business_id: businessId,
      analytics_date: analyticsDate,
    };
    if (branchId) whereClause.branch_id = branchId;
    else whereClause.branch_id = null;

    return await DailyAnalytics.findOne({
      where: whereClause,
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
  }

  async findByUuid(uuid, businessId) {
    return await DailyAnalytics.findOne({
      where: { uuid, business_id: businessId },
    });
  }

  /**
   * Abstract delta updater mapped rigidly over fields. Ex: payload = { total_sales_amount: 15.00 }
   */
  async appendDeltas(uuid, deltasMap, transaction) {
    const analytics = await DailyAnalytics.findByPk(uuid, { transaction });
    if (!analytics) return null;

    // Apply generic mapped additions structurally without replacing.
    for (const [key, value] of Object.entries(deltasMap)) {
      if (typeof value === 'number') {
        // Must convert types locally since decimals return strings mapped in Node
        const currentVal = parseFloat(analytics[key]) || 0;
        analytics[key] = currentVal + value;
      }
    }

    return await analytics.save({ transaction });
  }

  async fullOverwrite(uuid, payload, transaction) {
    return await DailyAnalytics.update(payload, {
      where: { uuid },
      transaction,
    });
  }

  async updateStatus(uuid, status, transaction) {
    return await DailyAnalytics.update({ status }, { where: { uuid }, transaction });
  }

  /** Totals per day and per branch between two dates (inclusive). */
  async findRange(businessId, { startDate, endDate, branchIds }) {
    const replacements = { businessId, startDate, endDate, branchIds };
    const type = sequelize.QueryTypes.SELECT;
    const from = `FROM daily_analytics
        WHERE business_id = :businessId AND branch_id IS NOT NULL
          AND analytics_date BETWEEN :startDate AND :endDate
          ${branchIds ? 'AND branch_id IN (:branchIds)' : ''}`;
    const sums = `SUM(total_sales_amount)::FLOAT  AS revenue,
                  SUM(total_orders_count)::INT    AS orders,
                  SUM(total_expense_amount)::FLOAT AS expenses,
                  SUM(net_profit_amount)::FLOAT   AS profit`;
    const [days, branches] = await Promise.all([
      sequelize.query(
        `SELECT analytics_date::TEXT AS date, ${sums} ${from} GROUP BY analytics_date ORDER BY 1`,
        { replacements, type },
      ),
      sequelize.query(`SELECT branch_id, ${sums} ${from} GROUP BY branch_id ORDER BY revenue DESC`, {
        replacements,
        type,
      }),
    ]);
    return { days, branches };
  }

  /** Distinct customers who bought something between two dates (inclusive). */
  async countActiveCustomers(businessId, { startDate, endDate, branchIds }) {
    const [row] = await sequelize.query(
      `SELECT COUNT(DISTINCT customer_uuid)::INT AS count
         FROM sales
        WHERE business_id = :businessId AND status = 'completed' AND deleted_at IS NULL
          AND (sold_at AT TIME ZONE 'UTC')::DATE BETWEEN :startDate AND :endDate
          ${branchIds ? 'AND branch_id IN (:branchIds)' : ''}`,
      {
        replacements: { businessId, startDate, endDate, branchIds },
        type: sequelize.QueryTypes.SELECT,
      },
    );
    return row.count;
  }

  async findAllPaginated(businessId, { limit, offset, branch_id, start_date, end_date }) {
    const where = { business_id: businessId };

    if (branch_id) where.branch_id = branch_id;

    if (start_date || end_date) {
      const Op = require('sequelize').Op;
      where.analytics_date = {};
      if (start_date) where.analytics_date[Op.gte] = start_date;
      if (end_date) where.analytics_date[Op.lte] = end_date;
    }

    return await DailyAnalytics.findAndCountAll({
      where,
      limit,
      offset,
      order: [['analytics_date', 'DESC']],
    });
  }
}

module.exports = new AnalyticsRepository();
