'use strict';

/**
 * "Goes well with" at the till. No AI model is involved: billing must be instant, work offline
 * from any AI service and cost nothing. Pairs are worked out once a day from 90 days of bills;
 * a suggestion is then two small lookups.
 */

const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { findPairs } = require('./pairs');
const repo = require('./repository');

const DAYS = 90;
const PER_PRODUCT = 15;
const MIN_SHARE = 0.03; // at least 3 of 100 buyers of the product also took the other one
const SHOWN = 12; // more than the box shows, so it refills at once when one is added or removed
const LATEST_WEIGHT = 1.5; // the product just added matters most
const HOUR = 60 * 60 * 1000;

const isoDay = (offset) => new Date(Date.now() + offset * 24 * HOUR).toISOString().slice(0, 10);
const SYSTEM_USER = '00000000-0000-0000-0000-000000000000';
const score = (r) => r.share * Math.log2(r.lift);

const running = new Map();

/** Work out the pairs of a business again. One run at a time. */
function refresh(businessId) {
  if (running.has(businessId)) return running.get(businessId);
  const job = (async () => {
    const { pairs } = await findPairs(businessId, { from: isoDay(-DAYS), to: isoDay(0) });
    const byProduct = new Map();
    const add = (product, other, own, p) => {
      const row = { product_id: product, with_product_id: other, bills: p.together, share: p.together / own, lift: p.lift };
      if (row.share >= MIN_SHARE) byProduct.set(product, [...(byProduct.get(product) || []), row]);
    };
    for (const p of pairs) {
      add(p.a, p.b, p.bills_a, p);
      add(p.b, p.a, p.bills_b, p);
    }
    const rows = [...byProduct.values()].flatMap((list) => list.sort((x, y) => score(y) - score(x)).slice(0, PER_PRODUCT));
    await repo.replacePairs({ businessId, userId: SYSTEM_USER }, rows);
    return rows.length;
  })().finally(() => running.delete(businessId));
  running.set(businessId, job);
  return job;
}

/** Best first. Several products on the bill that point to the same suggestion add up. */
function rank(pairs, latest) {
  const found = new Map();
  for (const p of pairs) {
    const points = score(p) * (p.product_id === latest ? LATEST_WEIGHT : 1);
    const item = found.get(p.with_product_id) || { product_id: p.with_product_id, points: 0, best: 0 };
    item.points += points;
    if (points > item.best) Object.assign(item, { best: points, because: p.product_id, share: p.share });
    found.set(p.with_product_id, item);
  }
  return [...found.values()].sort((a, b) => b.points - a.points);
}

/**
 * @param {{ businessId: string, userId: string, branchId: string|null }} ctx  from the authenticated request
 * @param {string[]} productIds  products on the bill, the latest one last
 */
async function suggest(ctx, productIds) {
  if (!ctx.branchId || !productIds.length) return [];
  const last = await repo.lastRun(ctx);
  if (!last) {
    // First use of a business: the bill must not wait for it
    refresh(ctx.businessId).catch((e) => logger.error(`[suggestions] ${e.message}`));
    return [];
  }
  const ranked = rank(await repo.pairsFor(ctx, productIds), productIds.at(-1)).slice(0, 40);
  if (!ranked.length) return [];
  const stock = new Map((await repo.sellable(ctx.businessId, ctx.branchId, ranked.map((r) => r.product_id))).map((s) => [s.product_uuid, s]));
  return ranked
    .filter((r) => stock.has(r.product_id))
    .slice(0, SHOWN)
    .map((r) => ({ ...stock.get(r.product_id), because_product_uuid: r.because, share_pct: Math.round(r.share * 100) }));
}

/** What became of the suggestions on a finished bill. Amounts come from the bill, not from the browser. */
async function saveResults(ctx, { sale_uuid: saleId, added, removed }) {
  const lines = await repo.billLines(ctx, saleId);
  if (!lines.length) throw ApiError.notFound('Bill not found');
  const amounts = new Map(lines.map((l) => [l.product_id, l.amount]));
  const rows = [
    ...[...new Set(added)].filter((id) => amounts.has(id)).map((id) => ({ productId: id, added: true, amount: amounts.get(id) })),
    ...[...new Set(removed)].filter((id) => !amounts.has(id)).map((id) => ({ productId: id, added: false, amount: 0 })),
  ];
  await repo.saveResults(ctx, rows.map((r) => ({ ...r, saleId, branchId: lines[0].branch_id })));
}

/** Once a day per business, when the till is quiet; at the latest after a day and a half. */
async function refreshDue() {
  for (const { id, quiet_minutes: quiet } of await repo.activeBusinesses()) {
    const last = await repo.lastRun({ businessId: id, userId: SYSTEM_USER });
    const age = last ? (Date.now() - last) / HOUR : Infinity;
    if (age > 36 || (age > 20 && quiet > 60)) {
      await refresh(id).catch((e) => logger.error(`[suggestions] ${e.message}`));
    }
  }
}

function startSuggestionRefresh() {
  const run = () => refreshDue().catch((e) => logger.error(`[suggestions] refresh failed: ${e.message}`));
  setTimeout(run, 60_000).unref();
  setInterval(run, HOUR).unref();
}

module.exports = { suggest, saveResults, refresh, rank, startSuggestionRefresh };
