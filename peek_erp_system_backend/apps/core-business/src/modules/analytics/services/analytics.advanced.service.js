const repo = require('../repositories/analytics.advanced.repository');
const logger = require('../../../globals/logger');

/**
 * Generates human-readable, actionable business insights from raw analytics data.
 * All insight text is specific, quantified, and business-focused.
 */
class InsightEngine {
  constructor(currencyCode = 'LKR') {
    this.currencyCode = currencyCode;
  }
  currency(v) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: this.currencyCode,
      maximumFractionDigits: 0,
    }).format(v || 0);
  }
  pct(v) {
    return `${Number(v || 0).toFixed(1)}%`;
  }
  num(v) {
    return Number(v || 0).toLocaleString();
  }

  salesInsights(trend, categories, topProducts, slowMovers) {
    const insights = [];

    if (trend.length >= 2) {
      const recent = trend.slice(-7);
      const older = trend.slice(-14, -7);
      const recentRevenue = recent.reduce((s, r) => s + Number(r.revenue), 0);
      const olderRevenue = older.reduce((s, r) => s + Number(r.revenue), 0);
      if (olderRevenue > 0) {
        const change = (((recentRevenue - olderRevenue) / olderRevenue) * 100).toFixed(1);
        const dir = change >= 0 ? 'up' : 'down';
        insights.push(
          `Revenue is ${dir} ${Math.abs(change)}% this week vs last week (${this.currency(recentRevenue)} vs ${this.currency(olderRevenue)}).`,
        );
      }

      const peak = [...trend].sort((a, b) => Number(b.revenue) - Number(a.revenue))[0];
      if (peak)
        insights.push(`Best day was ${peak.date} with ${this.currency(peak.revenue)} in revenue.`);
    }

    if (categories.length > 0) {
      const top = categories[0];
      const total = categories.reduce((s, c) => s + Number(c.revenue), 0);
      const share = total > 0 ? ((Number(top.revenue) / total) * 100).toFixed(1) : 0;
      insights.push(
        `"${top.category}" is the top-selling category, contributing ${share}% of total revenue (${this.currency(top.revenue)}).`,
      );

      if (categories.length > 1) {
        const bottom = categories[categories.length - 1];
        insights.push(
          `"${bottom.category}" has the lowest sales at ${this.currency(bottom.revenue)} — consider promotional activity.`,
        );
      }
    }

    if (topProducts.length > 0) {
      const p = topProducts[0];
      insights.push(
        `Top product: "${p.name}" with ${this.num(p.quantity_sold)} units sold, generating ${this.currency(p.revenue)}.`,
      );
    }

    if (slowMovers.length > 0) {
      const s = slowMovers[0];
      insights.push(
        `Slow mover alert: "${s.name}" has ${this.num(s.stock_qty)} units in stock but only sold ${this.num(s.qty_sold_in_period)} units recently.`,
      );
    }

    return insights;
  }

  inventoryInsights(summary, deadStock, expiry) {
    const insights = [];
    if (!summary) return insights;

    if (summary.out_of_stock > 0)
      insights.push(
        `${summary.out_of_stock} product(s) are out of stock — immediate restocking required to prevent lost sales.`,
      );

    if (summary.low_stock > 0)
      insights.push(
        `${summary.low_stock} product(s) are running low. Review purchase orders to avoid stockouts.`,
      );

    if (summary.overstock > 0)
      insights.push(
        `${summary.overstock} product(s) are overstocked. Consider promotions to improve cash flow (inventory value: ${this.currency(summary.total_inventory_value)}).`,
      );

    if (deadStock.length > 0) {
      const topDead = deadStock[0];
      const totalValue = deadStock.reduce((s, d) => s + Number(d.locked_value), 0);
      insights.push(
        `Dead stock: ${deadStock.length} items unsold for 60+ days, locking ${this.currency(totalValue)} in capital. "${topDead.name}" has the highest locked value at ${this.currency(topDead.locked_value)}.`,
      );
    }

    if (expiry.length > 0) {
      const critical = expiry.filter((e) => e.days_to_expiry <= 7);
      if (critical.length > 0)
        insights.push(
          `URGENT: ${critical.length} product(s) expire within 7 days. Act now to sell or write off.`,
        );
      else
        insights.push(
          `${expiry.length} product(s) expire within 30 days (at-risk value: ${this.currency(expiry.reduce((s, e) => s + Number(e.at_risk_value), 0))}).`,
        );
    }

    return insights;
  }

  customerInsights(summary, topCustomers, peakHours) {
    const insights = [];
    if (!summary) return insights;

    const retentionRate =
      summary.total_customers > 0
        ? (
            ((summary.total_customers - summary.new_customers) / summary.total_customers) *
            100
          ).toFixed(1)
        : 0;

    insights.push(
      `Average basket value is ${this.currency(summary.avg_basket_value)} with ${this.num(summary.total_transactions)} transactions in the period.`,
    );

    if (summary.new_customers > 0)
      insights.push(
        `${this.num(summary.new_customers)} new customers acquired — retention rate is ${retentionRate}%.`,
      );

    if (peakHours.length > 0) {
      const peak = [...peakHours].sort(
        (a, b) => Number(b.transaction_count) - Number(a.transaction_count),
      )[0];
      insights.push(
        `Peak shopping hour is ${peak.hour}:00–${peak.hour + 1}:00 with ${this.num(peak.transaction_count)} transactions — ideal for promotions and staffing.`,
      );
    }

    if (topCustomers.length > 0) {
      const top = topCustomers[0];
      insights.push(
        `Top customer "${top.name}" has spent ${this.currency(top.total_spend)} across ${this.num(top.visit_count)} visits — consider a loyalty reward.`,
      );
    }

    return insights;
  }

  profitInsights(byCategory, byProduct) {
    const insights = [];

    if (byCategory.length > 0) {
      const topMargin = [...byCategory].sort(
        (a, b) => Number(b.margin_pct) - Number(a.margin_pct),
      )[0];
      const topRevenue = byCategory[0];
      insights.push(
        `Highest margin category: "${topMargin.category}" at ${this.pct(topMargin.margin_pct)} — prioritise stocking and promotion.`,
      );
      if (topRevenue.category !== topMargin.category)
        insights.push(
          `"${topRevenue.category}" leads in revenue (${this.currency(topRevenue.revenue)}) but has a lower margin (${this.pct(topRevenue.margin_pct)}) — review pricing.`,
        );
    }

    if (byProduct.length > 0) {
      const lowMargin = byProduct.filter((p) => Number(p.margin_pct) < 10 && Number(p.revenue) > 0);
      if (lowMargin.length > 0)
        insights.push(
          `${lowMargin.length} product(s) have margins below 10%. Consider repricing or switching to higher-margin alternatives.`,
        );

      const highMargin = [...byProduct].sort(
        (a, b) => Number(b.margin_pct) - Number(a.margin_pct),
      )[0];
      if (highMargin)
        insights.push(
          `Highest-margin product: "${highMargin.name}" at ${this.pct(highMargin.margin_pct)} — increase its shelf visibility.`,
        );
    }

    return insights;
  }

  supplierInsights(suppliers, trend) {
    const insights = [];

    if (suppliers.length > 0) {
      const top = suppliers[0];
      const inactive = suppliers.filter((s) => s.status === 'inactive' || s.order_count === 0);
      insights.push(
        `Top supplier: "${top.name}" accounts for ${this.currency(top.total_purchased)} in purchases across ${this.num(top.order_count)} orders.`,
      );
      if (inactive.length > 0)
        insights.push(
          `${inactive.length} supplier(s) are inactive or have no recent orders — review supply chain diversity.`,
        );
    }

    if (trend.length >= 2) {
      const recentCost = trend.slice(-7).reduce((s, r) => s + Number(r.total_cost), 0);
      const olderCost = trend.slice(-14, -7).reduce((s, r) => s + Number(r.total_cost), 0);
      if (olderCost > 0) {
        const change = (((recentCost - olderCost) / olderCost) * 100).toFixed(1);
        insights.push(
          `Purchase costs ${change >= 0 ? 'increased' : 'decreased'} by ${Math.abs(change)}% this week — ${change >= 0 ? 'review supplier pricing' : 'good cost management'}.`,
        );
      }
    }

    return insights;
  }

  basketInsights(pairs, categories) {
    const insights = [];

    if (pairs.length > 0) {
      const top = pairs[0];
      insights.push(
        `Strongest pair: ${Math.round(top.share_pct)} of 100 customers who buy "${top.product_1}" also buy "${top.product_2}" (${this.num(top.frequency)} bills). Place them next to each other.`,
      );

      if (pairs.length > 2) {
        insights.push(
          `${pairs.length} product combinations identified. Consider cross-merchandising top pairs near each other on shelves.`,
        );
      }
    }

    if (categories.length > 0) {
      const topCat = categories[0];
      insights.push(
        `Customers buying from "${topCat.category_1}" frequently also buy from "${topCat.category_2}" — ideal for cross-category promotions.`,
      );
    }

    return insights;
  }

  transactionInsights(summary, paymentMethods, trend) {
    const insights = [];
    if (!summary) return insights;

    insights.push(
      `${this.num(summary.total_transactions)} transactions recorded with an average value of ${this.currency(summary.avg_transaction_value)} and ${Number(summary.avg_items_per_tx).toFixed(1)} items per transaction.`,
    );

    if (paymentMethods.length > 0) {
      // the list is ordered by revenue; "most common" means most transactions
      const top = [...paymentMethods].sort((x, y) => Number(y.count) - Number(x.count))[0];
      insights.push(
        `${top.method.charAt(0).toUpperCase() + top.method.slice(1)} is the most common payment method (${this.pct(top.pct)} of transactions, ${this.currency(top.revenue)}).`,
      );
    }

    if (summary.total_discounts > 0) {
      const discountRate =
        summary.total_revenue > 0
          ? (
              (Number(summary.total_discounts) /
                (Number(summary.total_revenue) + Number(summary.total_discounts))) *
              100
            ).toFixed(1)
          : 0;
      insights.push(
        `${this.currency(summary.total_discounts)} given in discounts (${discountRate}% of gross revenue).`,
      );
    }

    return insights;
  }

  discountInsights(summary, trend) {
    const insights = [];
    if (!summary) return insights;

    insights.push(
      `Discounts account for ${this.pct(summary.discount_rate_pct)} of gross revenue — ${this.currency(summary.total_discounts)} given across ${this.num(summary.discounted_count)} transactions.`,
    );

    if (Number(summary.discount_rate_pct) > 15)
      insights.push(`Discount rate exceeds 15% — review pricing strategy to protect margins.`);
    else if (Number(summary.discount_rate_pct) < 5)
      insights.push(
        `Low discount activity (${this.pct(summary.discount_rate_pct)}) — consider targeted promotions to drive volume.`,
      );

    if (trend.length > 0) {
      const peakDiscount = [...trend].sort(
        (a, b) => Number(b.total_discounts) - Number(a.total_discounts),
      )[0];
      insights.push(
        `Highest discount day: ${peakDiscount.date} with ${this.currency(peakDiscount.total_discounts)} in discounts.`,
      );
    }

    return insights;
  }

  forecastInsights(forecastProducts) {
    const insights = [];

    if (forecastProducts.length > 0) {
      const top = forecastProducts[0];
      insights.push(
        `"${top.product_name}" is the highest-demand product averaging ${Number(top.avg_daily_qty).toFixed(1)} units/day — ensure at least ${Math.ceil(Number(top.avg_daily_qty) * 30)} units in stock for the next 30 days.`,
      );

      const volatile = forecastProducts.filter(
        (p) => Number(p.max_daily_qty) > Number(p.avg_daily_qty) * 2,
      );
      if (volatile.length > 0)
        insights.push(
          `${volatile.length} product(s) show high demand volatility — maintain safety stock buffers of 20–30% above average.`,
        );
    }

    return insights;
  }

  pricingInsights(products) {
    const insights = [];

    if (products.length > 0) {
      const highMarkup = products.filter((p) => Number(p.markup_pct) > 50);
      const lowMarkup = products.filter(
        (p) => Number(p.markup_pct) < 10 && Number(p.units_sold) > 0,
      );

      if (highMarkup.length > 0)
        insights.push(
          `${highMarkup.length} product(s) have markup above 50% — these are strong margin drivers. Consider slight price reductions to boost volume.`,
        );

      if (lowMarkup.length > 0)
        insights.push(
          `${lowMarkup.length} product(s) sell with less than 10% markup — review purchase costs or adjust selling prices.`,
        );

      const top = products[0];
      insights.push(
        `"${top.name}" leads in revenue at ${this.currency(top.revenue)} with a markup of ${this.pct(top.markup_pct)}.`,
      );
    }

    return insights;
  }
}

// InsightEngine is instantiated per-request with the business currency

class AnalyticsAdvancedService {
  async getSalesAnalysis(businessId, query) {
    const { startDate, endDate, branchId, groupBy = 'day' } = query;

    const [trend, categories, topProducts, slowMovers, currency] = await Promise.all([
      repo.getSalesTrend(businessId, { startDate, endDate, branchId, groupBy }),
      repo.getCategoryBreakdown(businessId, { startDate, endDate, branchId }),
      repo.getTopProducts(businessId, { startDate, endDate, branchId, limit: 10 }),
      repo.getSlowMovers(businessId, { branchId, days: 30, limit: 10 }),
      repo.getBusinessCurrency(businessId),
    ]);
    const insights = new InsightEngine(currency);

    const summary = {
      total_revenue: trend.reduce((s, r) => s + Number(r.revenue), 0),
      total_orders: trend.reduce((s, r) => s + Number(r.orders), 0),
      total_discounts: trend.reduce((s, r) => s + Number(r.discounts), 0),
    };
    summary.avg_order_value =
      summary.total_orders > 0 ? summary.total_revenue / summary.total_orders : 0;

    return {
      trend: trend.map((r) => ({
        date: r.date,
        revenue: Number(r.revenue),
        orders: Number(r.orders),
        discounts: Number(r.discounts),
        avg_order_value: Number(r.avg_order_value),
        unique_customers: Number(r.unique_customers),
      })),
      categories: categories.map((c) => ({
        category: c.category,
        revenue: Number(c.revenue),
        quantity_sold: Number(c.quantity_sold),
        order_count: Number(c.order_count),
      })),
      top_products: topProducts.map((p) => ({
        product_id: p.product_id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        quantity_sold: Number(p.quantity_sold),
        revenue: Number(p.revenue),
        avg_price: Number(p.avg_price),
      })),
      slow_movers: slowMovers.map((p) => ({
        product_id: p.product_id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        stock_qty: Number(p.stock_qty),
        qty_sold_in_period: Number(p.qty_sold_in_period),
        revenue_in_period: Number(p.revenue_in_period),
        selling_price: Number(p.selling_price),
      })),
      summary,
      insights: insights.salesInsights(trend, categories, topProducts, slowMovers),
    };
  }

  async getInventoryAnalysis(businessId, query) {
    const { branchId } = query;

    const [stockLevels, stockSummary, deadStock, expiryAlerts, turnover, currency] =
      await Promise.all([
        repo.getStockLevels(businessId, { branchId }),
        repo.getStockSummary(businessId, { branchId }),
        repo.getDeadStock(businessId, { branchId, days: 60, limit: 20 }),
        repo.getExpiryAlerts(businessId, { branchId, withinDays: 30 }),
        repo.getStockTurnover(businessId, { branchId }),
        repo.getBusinessCurrency(businessId),
      ]);
    const insights = new InsightEngine(currency);

    return {
      stock_levels: stockLevels.map((s) => ({
        product_id: s.product_id,
        name: s.name,
        sku: s.sku,
        category: s.category,
        available_quantity: Number(s.available_quantity),
        low_stock_threshold: Number(s.low_stock_threshold),
        purchase_price: Number(s.purchase_price),
        selling_price: Number(s.selling_price),
        expiry_date: s.expiry_date,
        stock_status: s.stock_status,
      })),
      summary: stockSummary,
      dead_stock: deadStock.map((d) => ({
        product_id: d.product_id,
        name: d.name,
        sku: d.sku,
        category: d.category,
        available_quantity: Number(d.available_quantity),
        locked_value: Number(d.locked_value),
        last_sold_at: d.last_sold_at,
      })),
      expiry_alerts: expiryAlerts.map((e) => ({
        product_id: e.product_id,
        name: e.name,
        sku: e.sku,
        category: e.category,
        available_quantity: Number(e.available_quantity),
        expiry_date: e.expiry_date,
        days_to_expiry: Number(e.days_to_expiry),
        at_risk_value: Number(e.at_risk_value),
      })),
      turnover: turnover.map((t) => ({
        category: t.category,
        units_sold: Number(t.units_sold),
        cogs: Number(t.cogs),
        turnover_rate: Number(t.turnover_rate),
      })),
      insights: insights.inventoryInsights(stockSummary, deadStock, expiryAlerts),
    };
  }

  async getCustomerAnalysis(businessId, query) {
    const { startDate, endDate, branchId } = query;

    const [segmentation, peakHours, customerSummary, topCustomers, currency] = await Promise.all([
      repo.getCustomerSegmentation(businessId, { startDate, endDate, branchId }),
      repo.getPeakHours(businessId, { startDate, endDate, branchId }),
      repo.getCustomerSummary(businessId, { startDate, endDate, branchId }),
      repo.getTopCustomers(businessId, { startDate, endDate, branchId, limit: 10 }),
      repo.getBusinessCurrency(businessId),
    ]);
    const insights = new InsightEngine(currency);

    return {
      segmentation: segmentation.map((s) => ({
        week: s.week,
        unique_customers: Number(s.unique_customers),
        new_customers: Number(s.new_customers),
        returning_customers: Number(s.returning_customers),
      })),
      peak_hours: peakHours.map((h) => ({
        day_of_week: Number(h.day_of_week),
        hour: Number(h.hour),
        transaction_count: Number(h.transaction_count),
        revenue: Number(h.revenue),
        avg_transaction: Number(h.avg_transaction),
      })),
      summary: customerSummary
        ? {
            total_customers: Number(customerSummary.total_customers ?? 0),
            new_customers: Number(customerSummary.new_customers ?? 0),
            avg_basket_value: Number(customerSummary.avg_basket_value ?? 0),
            revenue_per_customer: Number(customerSummary.revenue_per_customer ?? 0),
            total_transactions: Number(customerSummary.total_transactions ?? 0),
          }
        : null,
      top_customers: topCustomers.map((c) => ({
        customer_id: c.customer_id,
        name: c.name,
        phone: c.phone,
        visit_count: Number(c.visit_count),
        total_spend: Number(c.total_spend),
        avg_basket: Number(c.avg_basket),
      })),
      insights: insights.customerInsights(customerSummary, topCustomers, peakHours),
    };
  }

  async getProfitAnalysis(businessId, query) {
    const { startDate, endDate, branchId } = query;

    const [byCategory, byProduct, revenueTrend, currency] = await Promise.all([
      repo.getProfitByCategory(businessId, { startDate, endDate, branchId }),
      repo.getProfitByProduct(businessId, { startDate, endDate, branchId, limit: 15 }),
      repo.getRevenueProfitTrend(businessId, { startDate, endDate, branchId }),
      repo.getBusinessCurrency(businessId),
    ]);
    const insights = new InsightEngine(currency);

    return {
      by_category: byCategory.map((c) => ({
        category: c.category,
        revenue: Number(c.revenue),
        cogs: Number(c.cogs),
        gross_profit: Number(c.gross_profit),
        margin_pct: Number(c.margin_pct),
      })),
      by_product: byProduct.map((p) => ({
        product_id: p.product_id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        revenue: Number(p.revenue),
        cogs: Number(p.cogs),
        gross_profit: Number(p.gross_profit),
        margin_pct: Number(p.margin_pct),
        qty_sold: Number(p.qty_sold),
      })),
      revenue_trend: revenueTrend.map((r) => ({
        date: r.date,
        revenue: Number(r.revenue),
        cogs: Number(r.cogs),
        gross_profit: Number(r.gross_profit),
      })),
      insights: insights.profitInsights(byCategory, byProduct),
    };
  }

  async getSupplierAnalysis(businessId, query) {
    const { startDate, endDate, branchId } = query;

    const [suppliers, trend, currency] = await Promise.all([
      repo.getSupplierPerformance(businessId, { startDate, endDate, branchId }),
      repo.getPurchaseTrend(businessId, { startDate, endDate, branchId }),
      repo.getBusinessCurrency(businessId),
    ]);
    const insights = new InsightEngine(currency);

    return {
      suppliers: suppliers.map((s) => ({
        supplier_id: s.supplier_id,
        name: s.name,
        status: s.status,
        order_count: Number(s.order_count),
        total_purchased: Number(s.total_purchased),
        avg_order_value: Number(s.avg_order_value),
        total_discount: Number(s.total_discount),
      })),
      trend: trend.map((t) => ({
        date: t.date,
        total_cost: Number(t.total_cost),
        order_count: Number(t.order_count),
        total_discount: Number(t.total_discount),
      })),
      insights: insights.supplierInsights(suppliers, trend),
    };
  }

  async getBasketAnalysis(businessId, query) {
    const { startDate, endDate, branchId } = query;

    const [pairs, categoryPairs, currency, till] = await Promise.all([
      repo.getBasketPairs(businessId, { startDate, endDate, branchId, limit: 20 }),
      repo.getCategoryPairs(businessId, { startDate, endDate, branchId, limit: 15 }),
      repo.getBusinessCurrency(businessId),
      repo.getSuggestionResults(businessId, { startDate, endDate, branchId }),
    ]);
    const insights = new InsightEngine(currency);

    const margins = await repo.getMargins(businessId, [...new Set(pairs.flatMap((p) => [p.product_1_id, p.product_2_id]))]);

    return {
      product_pairs: pairs.map((p) => ({
        product_1: p.product_1,
        product_2: p.product_2,
        product_1_id: p.product_1_id,
        product_2_id: p.product_2_id,
        frequency: Number(p.frequency),
        support_pct: Number(p.support_pct),
        share_pct: p.share_pct,
        lift: p.lift,
        margin_1_pct: margins.get(p.product_1_id) ?? null,
        margin_2_pct: margins.get(p.product_2_id) ?? null,
      })),
      till_suggestions: till,
      category_pairs: categoryPairs.map((c) => ({
        category_1: c.category_1,
        category_2: c.category_2,
        frequency: Number(c.frequency),
      })),
      insights: insights.basketInsights(pairs, categoryPairs),
    };
  }

  async getTransactionAnalysis(businessId, query) {
    const { startDate, endDate, branchId } = query;

    const [summary, paymentMethods, trend, currency] = await Promise.all([
      repo.getTransactionMetrics(businessId, { startDate, endDate, branchId }),
      repo.getPaymentMethodBreakdown(businessId, { startDate, endDate, branchId }),
      repo.getTransactionTrend(businessId, { startDate, endDate, branchId }),
      repo.getBusinessCurrency(businessId),
    ]);
    const insights = new InsightEngine(currency);

    return {
      summary: summary
        ? {
            total_transactions: Number(summary.total_transactions ?? 0),
            avg_transaction_value: Number(summary.avg_transaction_value ?? 0),
            max_transaction: Number(summary.max_transaction ?? 0),
            min_transaction: Number(summary.min_transaction ?? 0),
            total_revenue: Number(summary.total_revenue ?? 0),
            total_discounts: Number(summary.total_discounts ?? 0),
            avg_items_per_tx: Number(summary.avg_items_per_tx ?? 0),
          }
        : null,
      payment_methods: paymentMethods.map((m) => ({
        method: m.method,
        count: Number(m.count),
        revenue: Number(m.revenue),
        pct: Number(m.pct),
      })),
      trend: trend.map((t) => ({
        date: t.date,
        transactions: Number(t.transactions),
        revenue: Number(t.revenue),
        avg_items: Number(t.avg_items),
      })),
      insights: insights.transactionInsights(summary, paymentMethods, trend),
    };
  }

  async getDiscountAnalysis(businessId, query) {
    const { startDate, endDate, branchId } = query;

    const [summary, trend, currency] = await Promise.all([
      repo.getDiscountSummary(businessId, { startDate, endDate, branchId }),
      repo.getDiscountAnalysis(businessId, { startDate, endDate, branchId }),
      repo.getBusinessCurrency(businessId),
    ]);
    const insights = new InsightEngine(currency);

    return {
      summary: summary
        ? {
            total_transactions: Number(summary.total_transactions ?? 0),
            discounted_transactions: Number(summary.discounted_count ?? 0),
            total_revenue: Number(summary.net_revenue ?? 0),
            net_revenue: Number(summary.net_revenue ?? 0),
            discounted_count: Number(summary.discounted_count ?? 0),
            avg_discount_per_tx: Number(summary.avg_discount_per_tx ?? 0),
            gross_revenue: Number(summary.gross_revenue ?? 0),
            total_discounts: Number(summary.total_discounts ?? 0),
            discount_rate_pct: Number(summary.discount_rate_pct ?? 0),
          }
        : null,
      trend: trend.map((t) => ({
        date: t.date,
        total_transactions: Number(t.total_transactions),
        discounted_transactions: Number(t.discounted_transactions),
        revenue: Number(t.revenue),
        total_discounts: Number(t.total_discounts),
        avg_discount: Number(t.avg_discount),
      })),
      insights: insights.discountInsights(summary, trend),
    };
  }

  async getDemandForecast(businessId, query) {
    const { branchId, productId } = query;

    const [history, forecastBase, currency] = await Promise.all([
      repo.getDemandHistory(businessId, { productId, branchId, days: 90 }),
      repo.getForecastBase(businessId, { branchId }),
      repo.getBusinessCurrency(businessId),
    ]);
    const insights = new InsightEngine(currency);

    // Apply simple 7-day moving average forecast
    const forecast = this._applyMovingAverageForecast(forecastBase, 30);

    return {
      history: history.map((h) => ({
        date: h.date,
        product_id: h.product_id,
        product_name: h.product_name,
        quantity_sold: Number(h.quantity_sold),
      })),
      forecast,
      insights: insights.forecastInsights(forecastBase),
    };
  }

  _applyMovingAverageForecast(baseProducts, forecastDays = 30) {
    const today = new Date();
    return baseProducts.slice(0, 10).map((p) => {
      const avgDaily = Number(p.avg_daily_qty);
      const stdDev = (Number(p.max_daily_qty) - Number(p.min_daily_qty)) / 2;

      const points = [];
      for (let d = 1; d <= forecastDays; d++) {
        const date = new Date(today.getTime() + d * 24 * 60 * 60 * 1000);
        const dayOfWeek = date.getDay();
        // Weekend adjustment factor
        const factor = dayOfWeek === 0 || dayOfWeek === 6 ? 1.15 : 1.0;
        const projected = Math.max(0, Math.round(avgDaily * factor));
        points.push({
          date: date.toISOString().split('T')[0],
          projected_qty: projected,
          lower_bound: Math.max(0, Math.round(projected - stdDev)),
          upper_bound: Math.round(projected + stdDev),
        });
      }

      return {
        product_id: p.product_id,
        product_name: p.product_name,
        category: p.category,
        avg_daily_qty: avgDaily,
        days_with_sales: Number(p.days_with_sales),
        forecast_points: points,
        suggested_stock: Math.ceil(avgDaily * 30 * 1.2), // 20% buffer
      };
    });
  }

  async getTimeAnalysis(businessId, query) {
    const { startDate, endDate, branchId } = query;

    const [byHour, seasonal, trend, currency] = await Promise.all([
      repo.getDailySalesByHour(businessId, { startDate, endDate, branchId }),
      repo.getSeasonalTrend(businessId, { branchId }),
      repo.getSalesTrend(businessId, { startDate, endDate, branchId, groupBy: 'day' }),
      repo.getBusinessCurrency(businessId),
    ]);
    const insights = new InsightEngine(currency);

    const peakHour =
      byHour.length > 0
        ? [...byHour].sort((a, b) => Number(b.transactions) - Number(a.transactions))[0]
        : null;

    const peakMonth =
      seasonal.length > 0
        ? [...seasonal].sort((a, b) => Number(b.revenue) - Number(a.revenue))[0]
        : null;

    const timeInsights = [];
    if (peakHour)
      timeInsights.push(
        `Peak hour: ${peakHour.hour}:00 with ${Number(peakHour.transactions)} transactions and ${insights.currency(peakHour.revenue)} revenue.`,
      );
    if (peakMonth)
      timeInsights.push(
        `Strongest month: ${peakMonth.month_label} with ${insights.currency(peakMonth.revenue)} revenue — plan staffing and inventory accordingly.`,
      );

    return {
      by_hour: byHour.map((h) => ({
        hour: Number(h.hour),
        transactions: Number(h.transactions),
        revenue: Number(h.revenue),
        avg_value: Number(h.avg_value),
      })),
      seasonal: seasonal.map((s) => ({
        month: s.month,
        month_num: Number(s.month_num),
        month_label: s.month_label,
        transactions: Number(s.transactions),
        revenue: Number(s.revenue),
        avg_transaction: Number(s.avg_transaction),
      })),
      daily_trend: trend.map((r) => ({
        date: r.date,
        revenue: Number(r.revenue),
        orders: Number(r.orders),
      })),
      insights: timeInsights,
    };
  }

  async getPricingAnalysis(businessId, query) {
    const { startDate, endDate, branchId } = query;

    const [products, currency] = await Promise.all([
      repo.getPriceSalesCorrelation(businessId, { startDate, endDate, branchId, limit: 20 }),
      repo.getBusinessCurrency(businessId),
    ]);
    const insights = new InsightEngine(currency);

    return {
      products: products.map((p) => ({
        product_id: p.product_id,
        name: p.name,
        category: p.category,
        avg_selling_price: Number(p.avg_selling_price),
        avg_purchase_price: Number(p.avg_purchase_price),
        units_sold: Number(p.units_sold),
        revenue: Number(p.revenue),
        markup_pct: Number(p.markup_pct),
      })),
      insights: insights.pricingInsights(products),
    };
  }
}

module.exports = new AnalyticsAdvancedService();
