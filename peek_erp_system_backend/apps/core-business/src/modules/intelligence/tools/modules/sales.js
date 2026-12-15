'use strict';

const q = require('../../data/queries');
const repo = require('../../../analytics/repositories/analytics.advanced.repository');
const { metrics, table, chart, change } = require('../blocks');

const prev = (range) => ({ from: range.prevFrom, to: range.prevTo });
const margin = (r) => (r.revenue ? (r.gross_profit / r.revenue) * 100 : null);
const withDifference = (rows) =>
  rows.map((r) => ({ ...r, difference: r.revenue - r.previous, change: change(r.revenue, r.previous) }));
const bySize = (a, b) => Math.abs(b.difference) - Math.abs(a.difference);
const MOVE_COLUMNS = 'name revenue:money previous:money difference:money change:pct';

// The analytics repository takes the branch filter as one uuid or a list
const asQuery = ({ scope, range }) => ({ startDate: range.from, endDate: range.to, branchId: scope.branchIds });

const PATTERNS = {
  async hour(ctx) {
    const rows = await repo.getDailySalesByHour(ctx.scope.businessId, asQuery(ctx));
    return rows.map((r) => ({ name: `${String(r.hour).padStart(2, '0')}:00`, bills: Number(r.transactions), revenue: Number(r.revenue) }));
  },
  async weekday(ctx) {
    const rows = await repo.getPeakHours(ctx.scope.businessId, asQuery(ctx));
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days.map((name, d) => {
      const own = rows.filter((r) => Number(r.day_of_week) === d);
      return {
        name,
        bills: own.reduce((s, r) => s + Number(r.transaction_count), 0),
        revenue: own.reduce((s, r) => s + Number(r.revenue), 0),
      };
    });
  },
  async payment_method(ctx) {
    const rows = await repo.getPaymentMethodBreakdown(ctx.scope.businessId, asQuery(ctx));
    return rows.map((r) => ({ name: r.method, bills: Number(r.count), revenue: Number(r.revenue) }));
  },
};

module.exports = [
  {
    name: 'explain_sales_change',
    description: 'Why sales rose or fell: branches, categories and products behind the change, and bills versus bill size.',
    permissions: ['OVERVIEW:DAILY_ANALYTICS'],
    params: ['period', 'branch'],
    async run(ctx) {
      const [now, before, categories, products] = await Promise.all([
        q.totalsByBranch(ctx.scope, ctx.range),
        q.totalsByBranch(ctx.scope, prev(ctx.range)),
        q.productChange(ctx.scope, ctx.range, { by: 'category' }),
        q.productChange(ctx.scope, ctx.range),
      ]);
      const total = (rows, key) => rows.reduce((s, r) => s + r[key], 0);
      const [rev, revBefore] = [total(now, 'revenue'), total(before, 'revenue')];
      const [bills, billsBefore] = [total(now, 'bills'), total(before, 'bills')];
      const blocks = [
        metrics('overview', [
          ['revenue', rev, 'money', revBefore],
          ['bills', bills, 'num', billsBefore],
          ['average_bill', bills ? rev / bills : 0, 'money', billsBefore ? revBefore / billsBefore : null],
        ]),
      ];
      const ids = [...new Set([...now, ...before].map((b) => b.branch_id))];
      if (ids.length > 1) {
        const find = (rows, id) => rows.find((r) => r.branch_id === id)?.revenue || 0;
        const rows = ids.map((id) => ({ name: ctx.branchName(id), revenue: find(now, id), previous: find(before, id) }));
        blocks.push(table('branches', MOVE_COLUMNS, withDifference(rows).sort(bySize)));
      }
      blocks.push(
        table('categories', MOVE_COLUMNS, withDifference(categories).sort(bySize), { modelRows: 6 }),
        table('movers', MOVE_COLUMNS, withDifference(products).sort(bySize).slice(0, 20), { modelRows: 8 }),
      );
      return { blocks };
    },
  },
  {
    name: 'get_sales_trend',
    description: 'Revenue and profit over time (by day, week or month depending on the length).',
    permissions: ['OVERVIEW:DASHBOARD'],
    params: ['period', 'branch'],
    async run(ctx) {
      const unit = ctx.range.days <= 31 ? 'day' : ctx.range.days <= 120 ? 'week' : 'month';
      const rows = await q.trend(ctx.scope, ctx.range, unit);
      return { blocks: [chart('trend', 'line', 'date', ['revenue', 'gross_profit', 'net_profit'], rows, { model: true })] };
    },
  },
  {
    name: 'get_product_sales',
    description: 'Products ranked by revenue, quantity, profit, lowest margin, growth or decline.',
    permissions: ['OVERVIEW:DAILY_ANALYTICS'],
    params: ['period', 'branch'],
    properties: {
      rank: { type: 'string', enum: ['revenue', 'quantity', 'profit', 'lowest_margin', 'growth', 'decline'] },
      group: { type: 'string', enum: ['product', 'category'] },
    },
    async run(ctx) {
      const { rank = 'revenue', group = 'product' } = ctx.args;
      const order = {
        revenue: (a, b) => b.revenue - a.revenue,
        quantity: (a, b) => b.quantity - a.quantity,
        profit: (a, b) => b.gross_profit - a.gross_profit,
        lowest_margin: (a, b) => a.margin - b.margin,
        growth: (a, b) => b.difference - a.difference,
        decline: (a, b) => a.difference - b.difference,
      }[rank];
      const rows = withDifference(await q.productChange(ctx.scope, ctx.range, { by: group }))
        .map((r) => ({ ...r, margin: margin(r), previous_margin: r.previous ? (r.previous_gross_profit / r.previous) * 100 : null }))
        .filter((r) => (rank === 'growth' || rank === 'decline' ? true : r.revenue > 0))
        .sort(order);
      const top = rows.slice(0, 15);
      const value = { quantity: 'quantity', profit: 'gross_profit', lowest_margin: 'margin', growth: 'difference', decline: 'difference' }[rank] || 'revenue';
      return {
        blocks: [
          chart('products', 'bar', 'name', [value], top.slice(0, 10), {
            format: value === 'margin' ? 'pct' : value === 'quantity' ? 'num' : 'money',
          }),
          table('products', 'name quantity:num revenue:money change:pct gross_profit:money margin:pct previous_margin:pct', top, {
            total: rows.length,
            modelRows: 10,
          }),
        ],
      };
    },
  },
  {
    name: 'get_product_details',
    description: 'One product or a few with similar names: sales, margin and stock in each branch.',
    permissions: ['RETAIL:CURRENT_STOCK', 'OVERVIEW:DAILY_ANALYTICS'],
    params: ['period', 'branch'],
    properties: { product: { type: 'string', maxLength: 60, description: 'English product name or part of it' } },
    required: ['product'],
    async run(ctx) {
      const words = ctx.args.product.split(/\s+/).filter(Boolean).slice(0, 5);
      const found = words.length ? await q.findProducts(ctx.scope, words) : [];
      if (!found.length) return { blocks: [table('products', 'name', [])] };
      const productIds = found.map((p) => p.id);
      const [sales, stock] = await Promise.all([
        q.productChange(ctx.scope, ctx.range, { search: productIds }),
        q.stockPosition(ctx.scope, { day: ctx.day, productIds }),
      ]);
      return {
        blocks: [
          table(
            'products',
            'name quantity:num previous_quantity:num revenue:money change:pct gross_profit:money margin:pct',
            withDifference(sales).map((r) => ({ ...r, margin: margin(r) })),
          ),
          table(
            'stock',
            'product branch on_hand:num on_order:num per_day:num minimum:num price:money',
            stock.map((s) => ({ ...s, branch: ctx.branchName(s.branch_id) })),
            { modelRows: 15 },
          ),
        ],
      };
    },
  },
  {
    name: 'get_sales_patterns',
    description: 'Sales by hour, weekday or payment method, or products bought together.',
    permissions: ['OVERVIEW:DAILY_ANALYTICS'],
    params: ['period', 'branch'],
    properties: { by: { type: 'string', enum: ['hour', 'weekday', 'payment_method', 'bought_together'] } },
    required: ['by'],
    async run(ctx) {
      if (ctx.args.by === 'bought_together') {
        const pairs = await repo.getBasketPairs(ctx.scope.businessId, { ...asQuery(ctx), limit: 15 });
        return {
          blocks: [
            table(
              'pairs',
              'product with_product bills:num share:pct times_chance:num',
              pairs.map((p) => ({
                product: p.product_1,
                with_product: p.product_2,
                bills: Number(p.frequency),
                share: p.share_pct,
                times_chance: p.lift,
              })),
            ),
          ],
        };
      }
      const rows = await PATTERNS[ctx.args.by](ctx);
      return { blocks: [chart('patterns', 'bar', 'name', ['revenue'], rows), table('patterns', 'name bills:num revenue:money', rows, { modelRows: 24 })] };
    },
  },
  {
    name: 'get_staff_activity',
    description: 'Per cashier: bills, revenue, discounts, refunds and refund rate.',
    permissions: ['ADMINISTRATION:USER', 'RETAIL:SALES'],
    params: ['period', 'branch'],
    async run(ctx) {
      const rows = (await q.staffActivity(ctx.scope, ctx.range)).map((r) => ({
        ...r,
        employee: ctx.staffName(r.user_id),
        branch: ctx.branchName(r.branch_id),
        refund_rate: r.bills ? (r.refunds / r.bills) * 100 : 0,
      }));
      return {
        blocks: [
          table('staff', 'employee branch bills:num revenue:money discounts:money refunds:num refund_rate:pct cancelled:num', rows, {
            modelRows: 20,
          }),
        ],
      };
    },
  },
];
