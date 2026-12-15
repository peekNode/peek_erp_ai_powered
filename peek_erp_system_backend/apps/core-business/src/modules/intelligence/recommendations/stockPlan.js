'use strict';

/**
 * "What should I do with my stock today?" Fixed rules, no AI. The same rules make the drafts
 * (actions/drafts.js), so the list and the draft agree.
 */

const q = require('../data/queries');
const repo = require('../../analytics/repositories/analytics.advanced.repository');
const { reorderPlan, expiryRisk } = require('../tools/modules/inventory');

const LINES = 8;
const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] || 0), 0);

async function stockPlan(ctx) {
  const branch = ctx.selectedBranch?.uuid || null;
  // Another branch may have spare stock, so every branch the user may see is looked at
  const everywhere = { businessId: ctx.businessId, branchIds: ctx.accessibleBranchIds };
  const [position, risk, dead] = await Promise.all([
    q.stockPosition(everywhere, { day: ctx.day }),
    expiryRisk(ctx.scope, ctx.day, 14),
    repo.getDeadStock(ctx.businessId, { branchId: ctx.scope.branchIds, days: 60, limit: 50 }),
  ]);
  const plan = reorderPlan(position).filter((s) => s.suggested_order > 0 && (!branch || s.branch_id === branch));
  const named = (r) => ({ product: r.product, branch: ctx.branchName(r.branch_id) });
  const transfer = plan.filter((s) => s.donor);
  const expired = risk.filter((r) => r.days_left < 0).sort((a, b) => b.value - a.value);
  const soon = risk.filter((r) => r.days_left >= 0 && r.value_at_risk > 0);

  const items = [
    {
      kind: 'order', action: 'purchase_order', rows: plan, value: sum(plan, 'estimated_cost'),
      lost_per_day: plan.filter((s) => s.on_hand <= 0).reduce((s, r) => s + r.per_day * r.price, 0),
      line: (r) => ({ ...named(r), on_hand: r.on_hand, days_left: r.days_left, quantity: r.suggested_order, value: r.estimated_cost }),
    },
    {
      kind: 'transfer', action: 'stock_transfer', rows: transfer,
      value: transfer.reduce((s, r) => s + Math.min(r.suggested_order, r.donor.spare) * r.cost, 0),
      line: (r) => ({ ...named(r), from: ctx.branchName(r.donor.branch_id), quantity: Math.min(r.suggested_order, r.donor.spare), value: Math.min(r.suggested_order, r.donor.spare) * r.cost }),
    },
    {
      kind: 'expired', action: 'expired_write_off', rows: expired, value: sum(expired, 'value'),
      line: (r) => ({ ...named(r), expiry_date: r.expiry_date, quantity: r.quantity, value: r.value }),
    },
    {
      kind: 'expiring', action: null, rows: soon, value: sum(soon, 'value_at_risk'),
      line: (r) => ({ ...named(r), expiry_date: r.expiry_date, days_left: r.days_left, quantity: Math.round(r.unsold), value: r.value_at_risk }),
    },
    {
      kind: 'not_selling', action: null, rows: dead, value: dead.reduce((s, r) => s + Number(r.locked_value), 0),
      line: (r) => ({ product: r.name, branch: null, quantity: Number(r.available_quantity), value: Number(r.locked_value) }),
    },
  ];
  return items
    .filter((i) => i.rows.length)
    .map(({ rows, line, ...i }) => ({ ...i, count: rows.length, lines: rows.slice(0, LINES).map(line) }));
}

module.exports = { stockPlan };
