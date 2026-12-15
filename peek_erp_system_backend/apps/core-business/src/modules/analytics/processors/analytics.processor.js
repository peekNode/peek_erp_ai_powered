const analyticsRepository = require('../repositories/analytics.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class AnalyticsProcessor {
  /**
   * Universal Incremental Event Handler isolating status protection mapping directly via row locking.
   * Example Deltas payload: { total_sales_amount: 50.00, total_orders_count: 1 }
   */
  async processEventDeltas(businessId, branchId, dateRaw, deltas, transaction) {
    if (!transaction)
      throw ApiError.internal('AnalyticsProcessor requires an explicit transaction boundary.');

    // Normalize date string to DATEONLY format matching db: YYYY-MM-DD
    const analyticsDate = new Date(dateRaw).toISOString().split('T')[0];

    // 1. Ensure Existence natively mapping defaults
    // If it doesn't exist, it gets created with status 'calculated'
    await analyticsRepository.ensureRecordExists(businessId, branchId, analyticsDate, transaction);

    // 2. Extrapolate Row under strict locks
    const lockedAnalytics = await analyticsRepository.findByUniqueKeyLock(
      businessId,
      branchId,
      analyticsDate,
      transaction,
    );

    if (!lockedAnalytics) {
      throw ApiError.internal('Analytics Processor failed securing Row Lock boundaries.');
    }

    // 3. Status Gatekeeping
    if (lockedAnalytics.status === 'locked' || lockedAnalytics.status === 'finalized') {
      logger.warn(
        `Incremental Update blocked. DailyAnalytics for ${analyticsDate} is ${lockedAnalytics.status}.`,
      );
      throw ApiError.badRequest(
        `Cannot accept incremental transactions. The analytics day ${analyticsDate} is already ${lockedAnalytics.status}.`,
      );
    }

    // 4. Compute Extrapolations securely converting types
    const currentSalesVal = parseFloat(lockedAnalytics.total_sales_amount) || 0;
    const incomingSalesVal = deltas.total_sales_amount || 0;
    const computedGrossSale = currentSalesVal + incomingSalesVal;

    const currentOrdersVal = parseInt(lockedAnalytics.total_orders_count) || 0;
    const incomingOrdersVal = deltas.total_orders_count || 0;
    const computedOrderCount = currentOrdersVal + incomingOrdersVal;

    let computedAOV = 0;
    if (computedOrderCount > 0) {
      computedAOV = computedGrossSale / computedOrderCount;
    }

    // Merge explicitly computed ratios inside the standard summation iteration mapping
    const structuredDeltas = {
      ...deltas,
      average_order_value: computedAOV - (parseFloat(lockedAnalytics.average_order_value) || 0),
    };

    const result = await analyticsRepository.appendDeltas(
      lockedAnalytics.uuid,
      structuredDeltas,
      transaction,
    );
    logger.info(`AnalyticsProcessor safely executed deltas for ${analyticsDate}`);
    return result;
  }
}

module.exports = new AnalyticsProcessor();
