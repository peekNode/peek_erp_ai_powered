const analyticsProcessor = require('../processors/analytics.processor');
const { sequelize } = require('../../../models');
const logger = require('../../../globals/logger');

/**
 * Exposed Interface intended ONLY for usage natively within the Backend Repository Node environment.
 * Other modules (Sales, Finance, Inventory) import this and safely execute incremental logs transparently.
 */
class InternalAnalyticsService {
  async _executeIsolatedAppend(businessId, branchId, dateRaw, payload) {
    const t = await sequelize.transaction();
    try {
      await analyticsProcessor.processEventDeltas(businessId, branchId, dateRaw, payload, t);
      await t.commit();
      return true;
    } catch (e) {
      await t.rollback();
      logger.warn(`Background Analytics Event failed to append: ${e.message}`);
      // Return false to allow the primary calling module (like Sales) to proceed independently if desired,
      // or we can throw to cause absolute failure. Usually analytics is 'best effort' compared to hard ledger.
      // The prompt specified "These must: Use transactions, Respect locked status".
      throw e;
    }
  }

  async updateSalesAnalytics(businessId, branchId, dateRaw, salesPayload) {
    // Expected salesPayload: { amount: 120.00, is_new_customer: true, is_cash: true, is_card: false, etc }
    const deltas = {
      total_sales_amount: salesPayload.amount || 0,
      total_orders_count: 1,
      total_items_sold: salesPayload.items_count || 0,
    };

    // Categorize payments based on generic mappings
    if (salesPayload.payment_method === 'cash') deltas.cash_sales_amount = salesPayload.amount;
    // Card payments are recorded as payment_method 'bank' (or 'cheque') on sales.
    if (['card', 'bank', 'cheque'].includes(salesPayload.payment_method))
      deltas.card_sales_amount = salesPayload.amount;
    if (salesPayload.payment_method === 'online') deltas.online_sales_amount = salesPayload.amount;
    if (salesPayload.payment_method === 'credit') deltas.credit_sales_amount = salesPayload.amount;

    if (salesPayload.is_new_customer) deltas.new_customers_count = 1;

    return await this._executeIsolatedAppend(businessId, branchId, dateRaw, deltas);
  }

  async updatePaymentAnalytics(businessId, branchId, dateRaw, paymentPayload) {
    // If not tied directly to a sale, e.g. standalone expenses
    const deltas = {};
    if (paymentPayload.expense_amount) deltas.total_expense_amount = paymentPayload.expense_amount;

    return await this._executeIsolatedAppend(businessId, branchId, dateRaw, deltas);
  }

  /** Stock written off (expired, damaged) lowers the day's net profit by its cost. */
  async updateStockLossAnalytics(businessId, branchId, dateRaw, lossAmount) {
    if (!(lossAmount > 0)) return true;
    return await this._executeIsolatedAppend(businessId, branchId, dateRaw, {
      net_profit_amount: -Math.abs(lossAmount),
    });
  }

  async updateInventoryAnalytics(businessId, branchId, dateRaw, inventoryPayload) {
    // Abstractly map inventory logic into core variables.
    // Currently, `dailyAnalytics` has total_items_sold which we hooked into sales already.
    // This is a placeholder hook.
    return true;
  }

  async updateCustomerAnalytics(businessId, branchId, dateRaw, customerPayload) {
    const deltas = {
      total_customers_count: customerPayload.increment || 1,
    };

    return await this._executeIsolatedAppend(businessId, branchId, dateRaw, deltas);
  }

  async updateCreditAnalytics(businessId, branchId, dateRaw, creditPayload) {
    const deltas = {};
    if (creditPayload.given) deltas.total_credit_given = creditPayload.given;
    if (creditPayload.collected) deltas.total_credit_collected = creditPayload.collected;
    if (creditPayload.outstanding) deltas.outstanding_credit_amount = creditPayload.outstanding;

    return await this._executeIsolatedAppend(businessId, branchId, dateRaw, deltas);
  }
}

module.exports = new InternalAnalyticsService();
