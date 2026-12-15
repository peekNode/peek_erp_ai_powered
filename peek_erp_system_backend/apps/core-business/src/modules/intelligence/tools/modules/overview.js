'use strict';

const q = require('../../data/queries');
const { metrics, table, chart, alerts, change } = require('../blocks');
const { getSignals } = require('../../recommendations/signals');

const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] || 0), 0);
const prev = (range) => ({ from: range.prevFrom, to: range.prevTo });

async function headline({ scope, range }) {
  const [now, before] = await Promise.all([
    q.totalsByBranch(scope, range),
    // A day that has just begun always looks far worse than a whole one: compare nothing
    range.from === range.to && range.includesToday ? [] : q.totalsByBranch(scope, prev(range)),
  ]);
  const figure = (key, format = 'money') => [
    key,
    sum(now, key),
    format,
    before.length ? sum(before, key) : null,
  ];
  const bills = sum(now, 'bills');
  const billsBefore = sum(before, 'bills');
  return {
    now,
    before,
    block: metrics('overview', [
      figure('revenue'),
      figure('gross_profit'),
      figure('net_profit'),
      figure('bills', 'num'),
      [
        'average_bill',
        bills ? sum(now, 'revenue') / bills : 0,
        'money',
        billsBefore ? sum(before, 'revenue') / billsBefore : null,
      ],
    ]),
  };
}

function branchRows(now, before, branchName) {
  const old = new Map(before.map((b) => [b.branch_id, b]));
  return now.map((b) => ({
    branch: branchName(b.branch_id),
    revenue: b.revenue,
    change: change(b.revenue, old.get(b.branch_id)?.revenue),
    bills: b.bills,
    average_bill: b.bills ? b.revenue / b.bills : 0,
    gross_margin: b.revenue ? (b.gross_profit / b.revenue) * 100 : 0,
    net_profit: b.net_profit,
    previous_net_profit: old.get(b.branch_id)?.net_profit ?? null,
  }));
}

const BRANCH_COLUMNS =
  'branch revenue:money change:pct bills:num average_bill:money gross_margin:pct net_profit:money previous_net_profit:money';

module.exports = [
  {
    name: 'get_business_overview',
    description: 'Revenue, gross and net profit, bills and average bill for a period, against the period before.',
    permissions: ['OVERVIEW:DASHBOARD'],
    params: ['period', 'branch'],
    async run(ctx) {
      const { now, before, block } = await headline(ctx);
      const blocks = [block];
      if (now.length > 1) blocks.push(table('branches', BRANCH_COLUMNS, branchRows(now, before, ctx.branchName)));
      return { blocks };
    },
  },
  {
    name: 'compare_branches',
    description: 'Compare branches: revenue, change, bills, margin, net profit. Use for best or worst branch.',
    permissions: ['OVERVIEW:DASHBOARD'],
    params: ['period'],
    async run(ctx) {
      const { now, before } = await headline(ctx);
      const rows = branchRows(now, before, ctx.branchName);
      return {
        blocks: [
          chart('branches', 'bar', 'branch', ['revenue', 'net_profit'], rows),
          table('branches', BRANCH_COLUMNS, rows),
        ],
      };
    },
  },
  {
    name: 'get_business_alerts',
    description:
      'Ranked problems and opportunities found in the records right now (stock, margins, refunds, debts, waste, duplicates). Use for: what should I improve, risks, business health.',
    permissions: ['OVERVIEW:DASHBOARD'],
    params: ['branch'],
    async run(ctx) {
      return { blocks: [alerts((await getSignals(ctx)).slice(0, 12))] };
    },
  },
  {
    name: 'get_business_report',
    description: 'Everything for a written daily, weekly or monthly report in one call.',
    permissions: ['OVERVIEW:DASHBOARD', 'OVERVIEW:DAILY_ANALYTICS'],
    params: ['period', 'branch'],
    async run(ctx) {
      const [{ now, before, block }, categories, products, trend, signals] = await Promise.all([
        headline(ctx),
        q.productChange(ctx.scope, ctx.range, { by: 'category' }),
        q.productChange(ctx.scope, ctx.range),
        q.trend(ctx.scope, ctx.range, ctx.range.days > 62 ? 'month' : 'day'),
        getSignals(ctx),
      ]);
      const withChange = (rows) => rows.map((r) => ({ ...r, difference: r.revenue - r.previous }));
      const movers = withChange(products).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
      const blocks = [block];
      if (trend.length > 1) blocks.push(chart('trend', 'line', 'date', ['revenue', 'gross_profit'], trend));
      if (now.length > 1) blocks.push(table('branches', BRANCH_COLUMNS, branchRows(now, before, ctx.branchName)));
      blocks.push(
        table('categories', 'name revenue:money previous:money difference:money', withChange(categories), { modelRows: 6 }),
        table('movers', 'name revenue:money previous:money difference:money', movers.slice(0, 10), { modelRows: 6 }),
        alerts(signals.slice(0, 6)),
      );
      return { blocks };
    },
  },
];
module.exports.sum = sum;
module.exports.headline = headline;
