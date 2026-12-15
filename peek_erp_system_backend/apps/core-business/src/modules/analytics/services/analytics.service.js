const analyticsCalculator = require('../calculators/analytics.calculator');
const analyticsRepository = require('../repositories/analytics.repository');
const currentStockRepository = require('../../inventory/repositories/currentStock.repository');
const { sequelize, Purchase } = require('../../../models');
const { currentBranchScope } = require('../../../utils/requestContext');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDay = (d) => new Date(d).toISOString().slice(0, 10);
const sum = (rows, key) => Math.round(rows.reduce((s, r) => s + r[key], 0) * 100) / 100;

class AnalyticsService {
  /**
   * Headline figures for a period, the same figures for the equally long period before it,
   * the daily trend and the split per branch. Covers every branch the caller may see
   * unless one branch is asked for.
   */
  async getOverview(businessId, { start_date, end_date, branch_id }) {
    const endDate = isoDay(end_date || Date.now());
    const startDate = isoDay(start_date || new Date(endDate).getTime() - 29 * DAY_MS);
    const length = new Date(endDate).getTime() - new Date(startDate).getTime() + DAY_MS;
    const prevEnd = isoDay(new Date(startDate).getTime() - DAY_MS);
    const prevStart = isoDay(new Date(startDate).getTime() - length);

    const scope = currentBranchScope();
    const branchIds = branch_id ? [branch_id] : scope;
    const now = { startDate, endDate, branchIds };
    const before = { startDate: prevStart, endDate: prevEnd, branchIds };

    const [current, previous, customers, prevCustomers, stock, pendingPurchases] =
      await Promise.all([
        analyticsRepository.findRange(businessId, now),
        analyticsRepository.findRange(businessId, before),
        analyticsRepository.countActiveCustomers(businessId, now),
        analyticsRepository.countActiveCustomers(businessId, before),
        currentStockRepository.summary(businessId, { branch_ids: branchIds }),
        Purchase.count({
          where: {
            business_id: businessId,
            status: 'ordered',
            ...(branchIds ? { branch_id: branchIds } : {}),
          },
        }),
      ]);

    const totals = (rows, customerCount) => ({
      revenue: sum(rows, 'revenue'),
      orders: sum(rows, 'orders'),
      profit: sum(rows, 'profit'),
      customers: customerCount,
    });
    const today = current.days.find((d) => d.date === isoDay(Date.now()));
    return {
      period: { start_date: startDate, end_date: endDate },
      current: totals(current.days, customers),
      // No comparison unless the business has history for (nearly) all of the earlier period
      previous: previous.days.length >= (length / DAY_MS) * 0.9 ? totals(previous.days, prevCustomers) : null,
      today: { revenue: today?.revenue || 0, orders: today?.orders || 0 },
      low_stock: stock.low_stock,
      pending_purchases: pendingPurchases,
      trend: current.days,
      branches: current.branches,
    };
  }

  /**
   * The explicit API recalculate command natively spinning through local bounds and locking dates recursively.
   */
  async fullRecalculate(businessId, branchId, dateRaw, userId) {
    const t = await sequelize.transaction();
    try {
      const result = await analyticsCalculator.buildAbsoluteDay(businessId, branchId, dateRaw, t);
      await t.commit();
      logger.info(`Manual Recalculate hit by User: ${userId} for Date: ${dateRaw}`);
      return result;
    } catch (e) {
      await t.rollback();
      logger.error(`Failed executing Manual Recalculate for ${dateRaw}: ${e.message}`);
      throw e;
    }
  }

  async listAnalytics(businessId, query) {
    const { page, limit, branch_id, start_date, end_date } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await analyticsRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      branch_id,
      start_date,
      end_date,
    });

    return {
      analytics: rows,
      meta: { total: count, page, limit },
    };
  }

  /**
   * Status Manipulation Endpoint wrappers ensuring validations match before DB commit.
   */
  async finalize(uuid, businessId) {
    const record = await analyticsRepository.findByUuid(uuid, businessId);
    if (!record) throw ApiError.notFound('Analytics record missing.');

    if (record.status === 'locked') {
      throw ApiError.badRequest('Cannot finalize a locked record natively.');
    }

    if (record.status === 'finalized') return record;

    await analyticsRepository.updateStatus(uuid, 'finalized', null);
    return true;
  }

  async lock(uuid, businessId) {
    const record = await analyticsRepository.findByUuid(uuid, businessId);
    if (!record) throw ApiError.notFound('Analytics record missing.');

    if (record.status === 'draft' || record.status === 'calculated') {
      throw ApiError.badRequest('Must finalize the analytics day prior to absolute lock down.');
    }

    if (record.status === 'locked') return record;

    await analyticsRepository.updateStatus(uuid, 'locked', null);
    logger.info(`Analytics explicitly locked permanently for UUID: ${uuid}`);
    return true;
  }
}

module.exports = new AnalyticsService();
