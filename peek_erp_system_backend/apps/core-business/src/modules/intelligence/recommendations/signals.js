'use strict';

/**
 * Findings calculated from the records with fixed rules, no AI involved. They feed the
 * insights page and the get_business_alerts tool, so "what should I improve?" costs the
 * model a few hundred tokens instead of a pile of reports.
 *
 * Each finding: { key, kind, category, priority, branch_id, params }. The text is in
 * locales/*.json under signals.<kind>. `key` identifies the same finding next time, so a
 * dismissed one stays dismissed.
 */

const q = require('../data/queries');
const TtlCache = require('../assistant/cache');
const { CACHE } = require('../config');
const { addDays, resolvePeriod } = require('../tools/periods');
const logger = require('../../../globals/logger');

const cache = new TtlCache(200);
const sum = (rows, key) => rows.reduce((s, r) => s + r[key], 0);
const names = (rows, key = 'product', n = 3) => rows.slice(0, n).map((r) => r[key]).join(', ');
const last = (day, n) => ({ from: addDays(day, 1 - n), to: day });

const RULES = [
  {
    needs: ['RETAIL:CURRENT_STOCK'],
    async find({ scope, day, branchName }) {
      const { reorderPlan } = require('../tools/modules/inventory');
      const plan = reorderPlan(await q.stockPosition(scope, { day }));
      const out = [];
      for (const branch of new Set(plan.map((p) => p.branch_id))) {
        const own = plan.filter((p) => p.branch_id === branch);
        const empty = own.filter((p) => p.on_hand <= 0);
        // Goods delivered every few days are normally low just before the next delivery
        const soon = own.filter((p) => p.on_hand > 0 && p.days_left < 2 && p.on_order <= 0 && p.deliveries < 8);
        const lost = empty.reduce((s, p) => s + p.per_day * p.price, 0);
        if (empty.length) {
          out.push({
            key: `out_of_stock:${branch}`, kind: 'out_of_stock', category: 'inventory', branch_id: branch,
            priority: lost > 20000 ? 'high' : 'medium', weight: lost * 7,
            params: { branch: branchName(branch), count: empty.length, products: names(empty), lost },
          });
        }
        if (soon.length) {
          const value = soon.reduce((s, p) => s + p.per_day * p.price, 0);
          out.push({
            key: `runs_out:${branch}`, kind: 'runs_out', category: 'inventory', branch_id: branch,
            priority: 'medium', weight: value * 3,
            params: { branch: branchName(branch), count: soon.length, products: names(soon) },
          });
        }
      }
      return out;
    },
  },
  {
    needs: ['RETAIL:CURRENT_STOCK'],
    async find({ scope, day, branchName }) {
      const { expiryRisk } = require('../tools/modules/inventory');
      const risk = (await expiryRisk(scope, day, 7)).filter((r) => r.value_at_risk > 0);
      return [...new Set(risk.map((r) => r.branch_id))]
        .map((branch) => {
          const own = risk.filter((r) => r.branch_id === branch);
          const value = sum(own, 'value_at_risk');
          return {
            key: `expiring:${branch}`, kind: 'expiring', category: 'inventory', branch_id: branch,
            priority: value > 50000 ? 'high' : 'medium', weight: value,
            params: { branch: branchName(branch), value, products: names(own) },
          };
        })
        .filter((f) => f.params.value >= 2000);
    },
  },
  {
    needs: ['RETAIL:CURRENT_STOCK'],
    async find({ scope, day, branchName }) {
      const rows = await q.writeOffs(scope, last(day, 90));
      const out = [];
      for (const branch of new Set(rows.map((r) => r.branch_id))) {
        const missing = rows.filter((r) => r.branch_id === branch && r.kind === 'audit_correction');
        const value = sum(missing, 'value');
        if (value >= 10000) {
          out.push({
            key: `missing_stock:${branch}`, kind: 'missing_stock', category: 'inventory', branch_id: branch,
            priority: value > 50000 ? 'high' : 'medium', weight: value,
            params: { branch: branchName(branch), value, products: names(missing) },
          });
        }
      }
      return out;
    },
  },
  {
    needs: ['RETAIL:CURRENT_STOCK', 'OVERVIEW:DASHBOARD'],
    async find({ scope, day, branchName }) {
      // Expired stock as a share of sales, so a small branch is not hidden by a big one
      const [rows, totals] = await Promise.all([
        q.writeOffs(scope, last(day, 90)),
        q.totalsByBranch(scope, last(day, 90)),
      ]);
      const expired = rows.filter((r) => r.kind === 'expired_disposal');
      const [worst, next] = totals
        .filter((b) => b.revenue > 0)
        .map((b) => {
          const own = expired.filter((r) => r.branch_id === b.branch_id);
          return { id: b.branch_id, own, value: sum(own, 'value'), rate: (sum(own, 'value') / b.revenue) * 100 };
        })
        .sort((a, b) => b.rate - a.rate);
      if (!next || worst.value < 20000 || worst.rate < 1.8 * next.rate) return [];
      return [
        {
          key: `waste:${worst.id}`, kind: 'waste', category: 'inventory', branch_id: worst.id,
          priority: 'high', weight: worst.value,
          params: { branch: branchName(worst.id), value: worst.value, rate: worst.rate, next: next.rate, products: names(worst.own) },
        },
      ];
    },
  },
  {
    needs: ['OVERVIEW:DAILY_ANALYTICS'],
    async find({ scope, day }) {
      // Margin now against the same length of time three months earlier
      const range = { ...last(day, 30), prevFrom: addDays(day, -120), prevTo: addDays(day, -91) };
      const rows = await q.productChange(scope, range, { by: 'category' });
      return rows
        .filter((r) => r.revenue > 0 && r.previous > 0)
        .map((r) => ({
          ...r,
          margin: (r.gross_profit / r.revenue) * 100,
          before: (r.previous_gross_profit / r.previous) * 100,
        }))
        .filter((r) => r.before - r.margin >= 2.5)
        .map((r) => {
          const lost = ((r.before - r.margin) / 100) * r.revenue;
          return {
            key: `margin_drop:${r.name}`, kind: 'margin_drop', category: 'sales', branch_id: null,
            priority: lost > 100000 ? 'high' : 'medium', weight: lost,
            params: { category: r.name, margin: r.margin, before: r.before, lost },
          };
        });
    },
  },
  {
    needs: ['OVERVIEW:DASHBOARD'],
    async find({ scope, day, branchName }) {
      // Four whole weeks ending yesterday against the four before
      const yesterday = addDays(day, -1);
      const [now, before] = await Promise.all([
        q.totalsByBranch(scope, last(yesterday, 28)),
        q.totalsByBranch(scope, { from: addDays(yesterday, -55), to: addDays(yesterday, -28) }),
      ]);
      const out = [];
      for (const b of now) {
        const old = before.find((x) => x.branch_id === b.branch_id);
        const change = old?.revenue ? ((b.revenue - old.revenue) / old.revenue) * 100 : 0;
        if (change <= -7) {
          out.push({
            key: `sales_drop:${b.branch_id}`, kind: 'sales_drop', category: 'sales', branch_id: b.branch_id,
            priority: change <= -15 ? 'high' : 'medium', weight: old.revenue - b.revenue,
            params: { branch: branchName(b.branch_id), change: Math.abs(change), revenue: b.revenue, before: old.revenue },
          });
        }
        if (b.net_profit < 0) {
          out.push({
            key: `loss:${b.branch_id}`, kind: 'loss', category: 'finance', branch_id: b.branch_id,
            priority: 'high', weight: -b.net_profit,
            params: { branch: branchName(b.branch_id), loss: -b.net_profit },
          });
        }
      }
      return out;
    },
  },
  {
    needs: ['ADMINISTRATION:USER', 'RETAIL:SALES'],
    async find({ scope, day, branchName, staffName }) {
      const rows = (await q.staffActivity(scope, last(day, 90))).filter((r) => r.bills >= 300);
      const out = [];
      for (const r of rows) {
        const others = rows.filter((x) => x.user_id !== r.user_id);
        const rate = (r.refunds / r.bills) * 100;
        const usual = others.length ? (sum(others, 'refunds') / sum(others, 'bills')) * 100 : 0;
        if (r.refunds >= 10 && usual > 0 && rate > 2.5 * usual) {
          out.push({
            key: `refunds:${r.user_id}`, kind: 'refunds', category: 'staff', branch_id: r.branch_id,
            priority: 'high', weight: 200000,
            params: { employee: staffName(r.user_id), branch: branchName(r.branch_id), rate, usual, count: r.refunds },
          });
        }
      }
      return out;
    },
  },
  {
    needs: ['RETAIL:PURCHASE'],
    async find({ scope, day, branchName }) {
      const [duplicates, suppliers] = await Promise.all([
        q.duplicatePurchases(scope, last(day, 120)),
        q.suppliers(scope, { ...resolvePeriod({ period: 'last_365_days' }, day) }),
      ]);
      const out = duplicates.slice(0, 3).map((d) => ({
        key: `duplicate:${d.first_no}:${d.second_no}`, kind: 'duplicate_purchase', category: 'purchasing',
        branch_id: d.branch_id, priority: 'high', weight: d.amount * 2,
        params: { supplier: d.supplier, branch: branchName(d.branch_id), first: d.first_no, second: d.second_no, amount: d.amount, date: d.date },
      }));
      const byReturns = [...suppliers].sort((a, b) => b.returns - a.returns);
      const [worst, next] = byReturns;
      if (worst && worst.returns >= 5 && worst.returns > 2.5 * (next?.returns || 0)) {
        out.push({
          key: `supplier_returns:${worst.supplier}`, kind: 'supplier_returns', category: 'purchasing', branch_id: null,
          priority: 'medium', weight: worst.returned_value,
          params: { supplier: worst.supplier, count: worst.returns, next: next?.returns || 0, value: worst.returned_value },
        });
      }
      return out;
    },
  },
  {
    needs: ['FINANCE:LEDGER'],
    async find({ scope, day }) {
      const [owed, owing] = await Promise.all([
        q.outstanding(scope, { day, type: 'receivable' }),
        q.outstanding(scope, { day, type: 'payable' }),
      ]);
      const out = [];
      const late = owed.filter((r) => r.overdue > 0);
      const overdue = sum(late, 'overdue');
      if (overdue > 0) {
        out.push({
          key: 'overdue_customers', kind: 'overdue_customers', category: 'finance', branch_id: null,
          priority: overdue > 200000 ? 'high' : 'medium', weight: overdue,
          params: { value: overdue, count: late.length, parties: late.slice(0, 3).map((r) => r.party).join(', ') },
        });
      }
      const due = sum(owing, 'due_7_days') + sum(owing, 'overdue');
      if (due > 0) {
        out.push({
          key: 'supplier_payments_due', kind: 'supplier_payments_due', category: 'finance', branch_id: null,
          priority: 'medium', weight: due / 50,
          params: { value: due, count: owing.filter((r) => r.due_7_days + r.overdue > 0).length },
        });
      }
      return out;
    },
  },
];

const ORDER = { high: 0, medium: 1, low: 2 };

/** Findings the caller may see, most important first. A rule that fails is skipped and logged. */
async function getSignals(ctx) {
  const { mayUse } = require('../tools');
  const rules = RULES.map((r, i) => ({ ...r, i })).filter((r) => mayUse({ permissions: r.needs }, ctx.permissions));
  const key = JSON.stringify([ctx.scope, ctx.day, rules.map((r) => r.i)]);
  const hit = cache.get(key);
  if (hit) return hit;

  const found = [];
  // One after the other: these are background figures and share the connection pool with the shop
  for (const rule of rules) {
    try {
      found.push(...(await rule.find(ctx)));
    } catch (e) {
      logger.error(`[ai] insight rule ${rule.i} failed: ${e.message}`);
    }
  }
  // The scope is part of the key: a branch manager dismissing a finding must not hide the owner's
  const suffix = ctx.scope.branchIds ? `@${[...ctx.scope.branchIds].sort().join(',')}` : '';
  const result = found
    .sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || b.weight - a.weight)
    .map(({ weight: _weight, ...f }) => ({ ...f, id: null, key: shorten(f.key + suffix) }));
  cache.set(key, result, CACHE.signalsMs);
  return result;
}

function shorten(key) {
  if (key.length <= 200) return key;
  const hash = require('crypto').createHash('sha256').update(key).digest('hex').slice(0, 32);
  return `${key.slice(0, 160)}#${hash}`;
}

module.exports = { getSignals, clearSignalCache: () => cache.clear() };
