'use strict';

const q = require('../../data/queries');
const repo = require('../../../analytics/repositories/analytics.advanced.repository');
const advanced = require('../../../analytics/services/analytics.advanced.service');
const { metrics, table, chart } = require('../blocks');
const { addDays } = require('../periods');

const MAX_COVER_DAYS = 7;

/**
 * Days an order should last: one and a half delivery intervals, 2 to 7 days. Fish and
 * vegetables that arrive daily are ordered for 2 days; a week's supply would spoil.
 */
const coverDays = (s) =>
  Math.min(MAX_COVER_DAYS, Math.max(2, Math.ceil(s.deliveries ? (28 / s.deliveries) * 1.5 : MAX_COVER_DAYS)));

/**
 * What to order and where stock can be moved from instead. Pure arithmetic:
 * order = daily sales × days to cover + minimum − on hand − already on order.
 */
function reorderPlan(position, days = null) {
  return position
    .map((s) => ({ ...s, days_left: s.per_day > 0 ? s.on_hand / s.per_day : null }))
    .filter((s) => s.per_day > 0 && (s.on_hand <= s.minimum || s.days_left < Math.min(3, coverDays(s))))
    .map((s) => {
      const order = Math.max(0, Math.ceil(s.per_day * (days || coverDays(s)) + s.minimum - s.on_hand - s.on_order));
      // Another branch may give away what it will not sell in three weeks
      const donor = position
        .filter((o) => o.product_id === s.product_id && o.branch_id !== s.branch_id)
        .map((o) => ({ branch_id: o.branch_id, spare: Math.floor(o.on_hand - o.per_day * 21 - o.minimum) }))
        .filter((o) => o.spare >= Math.max(1, order / 2))
        .sort((a, b) => b.spare - a.spare)[0];
      return { ...s, suggested_order: order, estimated_cost: order * s.cost, donor: donor || null };
    })
    .sort((a, b) => a.days_left - b.days_left || b.per_day * b.price - a.per_day * a.price);
}

/** Expiring stock that will not sell in time at the current pace. */
async function expiryRisk(scope, day, days) {
  const [batches, position] = await Promise.all([
    q.expiring(scope, { day, days }),
    q.stockPosition(scope, { day }),
  ]);
  const pace = new Map(position.map((s) => [`${s.branch_id}|${s.product_id}`, s.per_day]));
  return batches
    .map((b) => {
      const sells = (pace.get(`${b.branch_id}|${b.product_id}`) || 0) * Math.max(0, b.days_left);
      const unsold = Math.max(0, b.quantity - sells);
      return { ...b, unsold, value_at_risk: b.quantity ? (b.value * unsold) / b.quantity : 0 };
    })
    .sort((a, b) => b.value_at_risk - a.value_at_risk);
}

module.exports = [
  {
    name: 'get_reorder_suggestions',
    description:
      'Products out of stock or running low: days left, suggested order quantity, and a branch that has spare stock to transfer.',
    permissions: ['RETAIL:CURRENT_STOCK'],
    params: ['branch'],
    properties: { cover_days: { type: 'integer', minimum: 1, maximum: 60 } },
    async run(ctx) {
      const position = await q.stockPosition(ctx.scope, { day: ctx.day });
      const plan = reorderPlan(position, ctx.args.cover_days);
      return {
        note: 'Suggested order = daily sales until the next usual delivery + minimum stock - in stock - on order.',
        blocks: [
          metrics('stock', [
            ['out_of_stock', position.filter((s) => s.on_hand <= 0 && s.per_day > 0).length],
            ['below_minimum', position.filter((s) => s.on_hand <= s.minimum).length],
            ['runs_out_3_days', plan.filter((s) => s.days_left < 3).length],
            ['estimated_cost', plan.reduce((s, r) => s + r.estimated_cost, 0), 'money'],
          ]),
          table(
            'reorder',
            'product branch on_hand:num on_order:num per_day:num days_left:num suggested_order:num estimated_cost:money transfer_from',
            plan.map((s) => ({ ...s, branch: ctx.branchName(s.branch_id), transfer_from: s.donor ? ctx.branchName(s.donor.branch_id) : null })),
          ),
        ],
      };
    },
  },
  {
    name: 'get_stock_risks',
    description: 'expiring: stock that will expire before it sells. dead: not selling. overstock: far more than needed. write_offs: expired, damaged or missing in a period. value: stock value by branch.',
    permissions: ['RETAIL:CURRENT_STOCK'],
    params: ['period', 'branch'],
    properties: { kind: { type: 'string', enum: ['expiring', 'dead', 'overstock', 'write_offs', 'value'] } },
    required: ['kind'],
    async run(ctx) {
      const named = (rows) => rows.map((r) => ({ ...r, branch: ctx.branchName(r.branch_id) }));
      switch (ctx.args.kind) {
        case 'expiring': {
          // As of today, whatever period was asked
          const rows = (await expiryRisk(ctx.scope, ctx.day, 14)).filter((r) => r.value_at_risk > 0);
          return {
            snapshot: true,
            blocks: [
              metrics('expiring', [
                ['value_at_risk', rows.reduce((s, r) => s + r.value_at_risk, 0), 'money'],
                ['already_expired', rows.filter((r) => r.days_left < 0).length],
              ]),
              table('expiring', 'product branch expiry_date:date days_left:num quantity:num unsold:num value_at_risk:money', named(rows)),
            ],
          };
        }
        case 'write_offs': {
          const rows = named(await q.writeOffs(ctx.scope, ctx.range));
          const groups = new Map();
          for (const r of rows) {
            const key = `${r.branch}|${r.kind}`;
            const g = groups.get(key) || { branch: r.branch, kind: r.kind, quantity: 0, value: 0 };
            g.quantity += r.quantity;
            g.value += r.value;
            groups.set(key, g);
          }
          return {
            blocks: [
              table('write_offs', 'branch kind quantity:num value:money', [...groups.values()].sort((a, b) => b.value - a.value)),
              table('products', 'product branch kind quantity:num value:money', rows, { modelRows: 8 }),
            ],
          };
        }
        case 'dead': {
          const rows = await repo.getDeadStock(ctx.scope.businessId, { branchId: ctx.scope.branchIds, days: 60, limit: 30 });
          const slow = (await q.stockPosition(ctx.scope, { day: ctx.day }))
            .filter((s) => s.on_hand > 0 && s.per_day * 180 < s.on_hand)
            .map((s) => ({ ...s, days_left: s.per_day ? s.on_hand / s.per_day : null }))
            .sort((a, b) => b.value - a.value);
          return {
            snapshot: true,
            blocks: [
              table(
                'dead',
                'product on_hand:num value:money last_sold:date',
                rows.map((r) => ({
                  product: r.name,
                  on_hand: Number(r.available_quantity),
                  value: Number(r.locked_value),
                  last_sold: r.last_sold_at ? new Date(r.last_sold_at).toISOString().slice(0, 10) : null,
                })),
              ),
              table('slow', 'product branch on_hand:num per_day:num days_left:num value:money', named(slow), { modelRows: 10 }),
            ],
          };
        }
        default: {
          const position = await q.stockPosition(ctx.scope, { day: ctx.day });
          if (ctx.args.kind === 'overstock') {
            const rows = position
              .filter((s) => s.per_day > 0 && s.on_hand > s.per_day * 60 + s.minimum)
              .map((s) => ({ ...s, days_left: s.on_hand / s.per_day }))
              .sort((a, b) => b.value - a.value);
            return { snapshot: true, blocks: [table('overstock', 'product branch on_hand:num per_day:num days_left:num value:money', named(rows))] };
          }
          const byBranch = new Map();
          for (const s of position) byBranch.set(s.branch_id, (byBranch.get(s.branch_id) || 0) + s.value);
          const rows = [...byBranch].map(([id, value]) => ({ branch: ctx.branchName(id), value }));
          return {
            snapshot: true,
            blocks: [
              metrics('stock', [['stock_value', rows.reduce((s, r) => s + r.value, 0), 'money']]),
              table('stock', 'branch value:money', rows),
            ],
          };
        }
      }
    },
  },
  {
    name: 'get_forecast',
    description: 'Estimate for the coming days: revenue, and demand of the best-selling products. Based on recent averages.',
    permissions: ['OVERVIEW:DAILY_ANALYTICS'],
    params: ['branch'],
    properties: { days: { type: 'integer', enum: [7, 14, 30] } },
    async run(ctx) {
      const days = ctx.args.days || 7;
      const [history, base] = await Promise.all([
        q.trend(ctx.scope, { from: addDays(ctx.day, -28), to: addDays(ctx.day, -1) }, 'day'),
        repo.getForecastBase(ctx.scope.businessId, { branchId: ctx.scope.branchIds }),
      ]);
      const weekday = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();
      const rows = Array.from({ length: days }, (_v, i) => {
        const date = addDays(ctx.day, i + 1);
        const same = history.filter((h) => weekday(h.date) === weekday(date)).map((h) => h.revenue);
        const mean = same.length ? same.reduce((s, v) => s + v, 0) / same.length : 0;
        return { date, expected_revenue: mean, low: same.length ? Math.min(...same) : 0, high: same.length ? Math.max(...same) : 0 };
      });
      const total = (key) => rows.reduce((s, r) => s + r[key], 0);
      const demand = advanced._applyMovingAverageForecast(base, days).map((p) => ({
        product: p.product_name,
        per_day: p.avg_daily_qty,
        expected_quantity: p.forecast_points.reduce((s, d) => s + d.projected_qty, 0),
      }));
      return {
        note: `Estimate only: average of the same weekdays in the last 4 weeks; no holidays or promotions. Covers the next ${days} days.`,
        blocks: [
          metrics('forecast', [
            ['expected_revenue', total('expected_revenue'), 'money'],
            ['low', total('low'), 'money'],
            ['high', total('high'), 'money'],
          ]),
          chart('forecast', 'line', 'date', ['expected_revenue', 'low', 'high'], rows),
          table('demand', 'product per_day:num expected_quantity:num', demand),
        ],
      };
    },
  },
];
module.exports.coverDays = coverDays;
module.exports.reorderPlan = reorderPlan;
module.exports.expiryRisk = expiryRisk;
