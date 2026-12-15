'use strict';

/** Customers and suppliers. Contact details are never selected. */

const q = require('../../data/queries');
const { metrics, table, change } = require('../blocks');
const { sum } = require('./overview');

module.exports = [
  {
    name: 'get_customers',
    description: 'top: customers who spent most in a period. lapsed: regular customers who stopped buying for a number of days.',
    permissions: ['CRM:CUSTOMER', 'OVERVIEW:DAILY_ANALYTICS'],
    params: ['period', 'branch'],
    properties: {
      kind: { type: 'string', enum: ['top', 'lapsed'] },
      days: { type: 'integer', minimum: 14, maximum: 300, description: 'lapsed only, default 60' },
    },
    required: ['kind'],
    async run(ctx) {
      if (ctx.args.kind === 'lapsed') {
        const rows = await q.lapsedCustomers(ctx.scope, { day: ctx.day, days: ctx.args.days || 60, limit: 50 });
        return {
          snapshot: true,
          note: `Regular = 3 or more bills in the last 365 days. Lapsed = none for ${ctx.args.days || 60} days. Revenue covers those 365 days.`,
          blocks: [table('lapsed', 'customer bills:num revenue:money last_visit:date days_since:num', rows, { total: rows[0]?.total || 0, modelRows: 8 })],
        };
      }
      const [rows, [counts]] = await Promise.all([
        q.topCustomers(ctx.scope, ctx.range, 20),
        q.customerCounts(ctx.scope, ctx.range),
      ]);
      return {
        blocks: [
          metrics('customers', [
            ['active_customers', counts.active_customers],
            ['new_customers', counts.new_customers],
            ['average_bill', counts.average_bill, 'money'],
          ]),
          table('customers', 'customer bills:num revenue:money average_bill:money last_visit:date', rows, { modelRows: 8 }),
        ],
      };
    },
  },
  {
    name: 'get_purchases',
    description: 'Purchasing per supplier: orders, amount, change, returned goods; open orders; possible duplicate deliveries.',
    permissions: ['RETAIL:PURCHASE'],
    params: ['period', 'branch'],
    async run(ctx) {
      const [rows, open, duplicates] = await Promise.all([
        q.suppliers(ctx.scope, ctx.range),
        q.openPurchases(ctx.scope),
        q.duplicatePurchases(ctx.scope, ctx.range),
      ]);
      const blocks = [
        metrics('purchases', [
          ['purchases', sum(rows, 'amount'), 'money', sum(rows, 'previous') || null],
          ['orders', sum(rows, 'orders')],
          ['returned_value', sum(rows, 'returned_value'), 'money'],
          ['open_orders', sum(open, 'count')],
        ]),
        table(
          'suppliers',
          'supplier orders:num amount:money change:pct returns:num returned_value:money',
          rows.map((r) => ({ ...r, change: change(r.amount, r.previous) })),
          { modelRows: 18 },
        ),
      ];
      if (duplicates.length) {
        blocks.push(
          table('duplicates', 'supplier branch date:date first_no second_no amount:money', duplicates.map((d) => ({ ...d, branch: ctx.branchName(d.branch_id) }))),
        );
      }
      return { blocks };
    },
  },
];
