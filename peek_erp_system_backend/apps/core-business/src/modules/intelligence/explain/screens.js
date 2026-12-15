'use strict';

/**
 * The screens that can be explained. Each loads its figures here, on the server, from the same
 * service the screen uses: figures sent by the browser are never passed to the model.
 * `sections` are the charts on the screen; the value says which parts of the data belong to it.
 */

const advanced = require('../../analytics/services/analytics.advanced.service');
const q = require('../data/queries');
const { t } = require('../locales');
const { stockPlan } = require('../recommendations/stockPlan');

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ANALYTICS = ['OVERVIEW:DAILY_ANALYTICS'];
const query = (ctx, r) => ({ startDate: r.from, endDate: r.to, branchId: ctx.scope.branchIds, groupBy: r.unit });
const screen = (load, sections, needs = ANALYTICS) => ({ load, sections, needs });

const SCREENS = {
  overview: screen(
    async (ctx, r) => {
      const [now, before, trend] = await Promise.all([
        q.totalsByBranch(ctx.scope, r),
        q.totalsByBranch(ctx.scope, { from: r.prevFrom, to: r.prevTo }),
        q.trend(ctx.scope, r, r.unit),
      ]);
      const branches = now.map((b) => {
        const old = before.find((x) => x.branch_id === b.branch_id);
        return {
          branch: ctx.branchName(b.branch_id), revenue: b.revenue, revenue_period_before: old?.revenue ?? null,
          change_in_percent: old?.revenue ? ((b.revenue - old.revenue) / old.revenue) * 100 : null,
          bills: b.bills, net_profit: b.net_profit, net_profit_period_before: old?.net_profit ?? null,
        };
      });
      return { branches, trend };
    },
    { trend: ['trend'], branches: ['branches'] },
    ['OVERVIEW:DASHBOARD'],
  ),
  sales: screen((ctx, r) => advanced.getSalesAnalysis(ctx.businessId, query(ctx, r)), {
    trend: ['summary', 'trend'], categories: ['categories'], top_products: ['summary', 'top_products'], slow_movers: ['slow_movers'],
  }),
  inventory: screen(
    async (ctx, r) => {
      const { stock_levels: levels, ...rest } = await advanced.getInventoryAnalysis(ctx.businessId, query(ctx, r));
      return { ...rest, low_or_out_of_stock: levels.filter((s) => s.stock_status === 'out_of_stock' || s.stock_status === 'low_stock') };
    },
    {
      status: ['summary'], turnover: ['turnover'], low_stock: ['summary', 'low_or_out_of_stock'],
      dead_stock: ['dead_stock'], expiry_alerts: ['expiry_alerts'],
    },
  ),
  customers: screen(async (ctx, r) => {
    const { peak_hours: hours, ...rest } = await advanced.getCustomerAnalysis(ctx.businessId, query(ctx, r));
    const sum = (key, name) => Object.entries(hours.reduce((all, h) => ({ ...all, [h[key]]: (all[h[key]] || 0) + h.transaction_count }), {}))
      .map(([k, bills]) => ({ [key]: name(k), bills })).sort((a, b) => b.bills - a.bills);
    return { ...rest, busiest_hours: sum('hour', (h) => `${h}:00`), busiest_days: sum('day_of_week', (d) => DAYS[d]) };
  }, {
    segmentation: ['summary', 'segmentation'], peak_hours: ['busiest_hours', 'busiest_days'], top_customers: ['summary', 'top_customers'],
  }),
  profit: screen((ctx, r) => advanced.getProfitAnalysis(ctx.businessId, query(ctx, r)), {
    trend: ['revenue_trend'], by_category: ['by_category'], by_product: ['by_product'],
  }),
  suppliers: screen((ctx, r) => advanced.getSupplierAnalysis(ctx.businessId, query(ctx, r)), {
    trend: ['trend'], suppliers: ['suppliers'],
  }),
  basket: screen((ctx, r) => advanced.getBasketAnalysis(ctx.businessId, query(ctx, r)), {
    pairs: ['product_pairs'], categories: ['category_pairs'], till: ['till_suggestions'],
  }),
  transactions: screen((ctx, r) => advanced.getTransactionAnalysis(ctx.businessId, query(ctx, r)), {
    trend: ['summary', 'trend'], payment_methods: ['payment_methods'],
  }),
  time: screen((ctx, r) => advanced.getTimeAnalysis(ctx.businessId, query(ctx, r)), {
    by_hour: ['by_hour'], seasonal: ['seasonal'],
  }),
  pricing: screen((ctx, r) => advanced.getPricingAnalysis(ctx.businessId, query(ctx, r)), { products: ['products'] }),
  discounts: screen((ctx, r) => advanced.getDiscountAnalysis(ctx.businessId, query(ctx, r)), { trend: ['summary', 'trend'] }),
  forecast: screen(
    async (ctx, r) => {
      const { forecast } = await advanced.getDemandForecast(ctx.businessId, query(ctx, r));
      return { demand: forecast.map((f) => ({ product: f.product_name, per_day: f.avg_daily_qty, next_30_days: f.avg_daily_qty * 30, suggested_stock: f.suggested_stock })) };
    },
    { products: ['demand'] },
  ),
  // The Inventory page itself
  stock: screen(
    async (ctx) => {
      const plan = await stockPlan(ctx);
      // The same sentences the screen shows, so the model cannot misread a bare number
      return {
        to_do: plan.map((i) => `${t('en', `stock_plan.${i.kind}.title`, i, ctx.currency)}. ${t('en', `stock_plan.${i.kind}.text`, i, ctx.currency)}`
          + (i.lost_per_day > 0 ? ` ${t('en', 'stock_plan.lost', { lost: i.lost_per_day }, ctx.currency)}` : '')),
        ...Object.fromEntries(plan.map((i) => [
          `most_important_to_${i.kind}`,
          i.lines.slice(0, 5).map(({ branch, from, ...l }) => ({ ...l, ...(from ? { move_from: from, move_to: branch } : { branch }) })),
        ])),
      };
    },
    {},
    ['RETAIL:CURRENT_STOCK'],
  ),
};

/** Screens whose figures are about now, not about the chosen period. */
const SNAPSHOT = new Set(['inventory', 'forecast', 'stock']);

module.exports = { SCREENS, SNAPSHOT };
