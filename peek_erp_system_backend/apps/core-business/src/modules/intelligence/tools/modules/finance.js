'use strict';

const q = require('../../data/queries');
const { metrics, table, chart } = require('../blocks');
const { sum } = require('./overview');

module.exports = [
  {
    name: 'get_profit_loss',
    description: 'Profit and loss: revenue, cost of goods, gross profit, operating expenses by type, net profit.',
    permissions: ['OVERVIEW:DASHBOARD', 'FINANCE:LEDGER'],
    params: ['period', 'branch'],
    async run(ctx) {
      const [now, before, expenses] = await Promise.all([
        q.totalsByBranch(ctx.scope, ctx.range),
        q.totalsByBranch(ctx.scope, { from: ctx.range.prevFrom, to: ctx.range.prevTo }),
        q.expenses(ctx.scope, ctx.range),
      ]);
      const old = (fn) => (before.length ? fn(before) : null);
      const cogs = (r) => sum(r, 'revenue') - sum(r, 'gross_profit');
      const opex = (r) => sum(r, 'gross_profit') - sum(r, 'net_profit');
      return {
        note: 'Monthly bills such as salaries and rent count on the day they were paid, so part of a month can look better or worse than the whole.',
        blocks: [
          metrics('profit_loss', [
            ['revenue', sum(now, 'revenue'), 'money', old((r) => sum(r, 'revenue'))],
            ['cost_of_goods', cogs(now), 'money', old(cogs)],
            ['gross_profit', sum(now, 'gross_profit'), 'money', old((r) => sum(r, 'gross_profit'))],
            ['operating_expenses', opex(now), 'money', old(opex)],
            ['net_profit', sum(now, 'net_profit'), 'money', old((r) => sum(r, 'net_profit'))],
          ]),
          table(
            'expenses',
            'expense amount:money previous:money difference:money',
            expenses.map((e) => ({ ...e, difference: e.amount - e.previous })),
          ),
        ],
      };
    },
  },
  {
    name: 'get_outstanding_payments',
    description: 'receivable: what customers owe us. payable: what we owe suppliers. Balance, overdue, due within 7 days.',
    permissions: ['FINANCE:LEDGER'],
    params: ['branch'],
    properties: { type: { type: 'string', enum: ['receivable', 'payable'] } },
    async run(ctx) {
      const types = ctx.args.type ? [ctx.args.type] : ['receivable', 'payable'];
      const lists = await Promise.all(types.map((type) => q.outstanding(ctx.scope, { day: ctx.day, type })));
      return {
        blocks: lists.flatMap((rows, i) => [
          metrics(types[i], [
            ['balance', sum(rows, 'balance'), 'money'],
            ['overdue', sum(rows, 'overdue'), 'money'],
            ['due_7_days', sum(rows, 'due_7_days'), 'money'],
          ]),
          table(types[i], 'party bills:num balance:money overdue:money due_7_days:money days_overdue:num', rows, { modelRows: 8 }),
        ]),
      };
    },
  },
  {
    name: 'get_cash_flow',
    description: 'Money in and out of tills and banks in a period, and payments due within 7 days.',
    permissions: ['FINANCE:LEDGER'],
    params: ['period', 'branch'],
    async run(ctx) {
      const [rows, owed, owing] = await Promise.all([
        q.cashFlow(ctx.scope, ctx.range),
        q.outstanding(ctx.scope, { day: ctx.day, type: 'receivable' }),
        q.outstanding(ctx.scope, { day: ctx.day, type: 'payable' }),
      ]);
      const weekly = ctx.range.days > 31;
      const points = weekly ? groupByWeek(rows) : rows;
      return {
        blocks: [
          metrics('cash_flow', [
            ['money_in', sum(rows, 'money_in'), 'money'],
            ['money_out', sum(rows, 'money_out'), 'money'],
            ['net_cash', sum(rows, 'money_in') - sum(rows, 'money_out'), 'money'],
            ['suppliers_due_7_days', sum(owing, 'due_7_days') + sum(owing, 'overdue'), 'money'],
            ['customers_due_7_days', sum(owed, 'due_7_days'), 'money'],
          ]),
          chart('cash_flow', 'bar', 'date', ['money_in', 'money_out'], points),
        ],
      };
    },
  },
];

function groupByWeek(rows) {
  const weeks = new Map();
  for (const r of rows) {
    const d = new Date(`${r.date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const key = d.toISOString().slice(0, 10);
    const w = weeks.get(key) || { date: key, money_in: 0, money_out: 0 };
    w.money_in += r.money_in;
    w.money_out += r.money_out;
    weeks.set(key, w);
  }
  return [...weeks.values()];
}
