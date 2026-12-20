'use strict';

/**
 * Works out what a draft contains. Quantities come from fixed rules (or from the person who
 * asked), prices and suppliers from the records; the AI model supplies names only.
 */

const q = require('../data/queries');
const { reorderPlan } = require('../tools/modules/inventory');

const round2 = (v) => Math.round(v * 100) / 100;
const round3 = (v) => Math.round(v * 1000) / 1000; // quantities: to the gram
const amountOf = (lines) => round2(lines.reduce((s, l) => s + l.quantity * l.unit_cost, 0));

/** Words of a name, for a search. Null when there is nothing to search for. */
const words = (name) => {
  const list = name.split(/[^\p{L}\p{M}\p{N}.]+/u).filter(Boolean).slice(0, 8);
  return list.length ? list : null;
};

/** Exactly one record, or a note that says why not. Never guesses between two. */
async function resolve(find, scope, name, what, notes) {
  const list = words(name) ? await find(scope, words(name)) : [];
  const hit = list.find((r) => r.name.toLowerCase() === name.toLowerCase()) || (list.length === 1 ? list[0] : null);
  if (!hit) {
    notes.push(
      list.length
        ? `${what} "${name}" matches several: ${list.map((r) => r.name).join(', ')}. Ask which one.`
        : `${what} "${name}" was not found.`,
    );
  }
  return hit;
}

/** Products and quantities the person named. The same product twice is added up. */
async function namedItems(scope, items, notes) {
  const out = new Map();
  for (const item of items) {
    const product = await resolve(q.findProducts, scope, item.product, 'Product', notes);
    if (!product) continue;
    const before = out.get(product.id)?.quantity || 0;
    out.set(product.id, { product_id: product.id, product: product.name, quantity: round3(before + item.quantity) });
  }
  return [...out.values()];
}

/** Draft lines from batches, the first to expire first. */
function fromBatches(batches, quantity) {
  const lines = [];
  let open = quantity;
  for (const b of batches) {
    if (open <= 0) break;
    const take = round2(Math.min(open, b.available));
    if (take <= 0) continue;
    lines.push({ stock_id: b.stock_id, product_id: b.product_id, product: b.product, quantity: take, unit_cost: b.unit_cost, expiry_date: b.expiry_date, available: b.available });
    open = round2(open - take);
  }
  return { lines, missing: Math.max(0, open) };
}

const group = (rows, key) => {
  const map = new Map();
  for (const r of rows) map.set(key(r), [...(map.get(key(r)) || []), r]);
  return [...map.values()];
};

/** One order per branch and supplier. */
async function purchaseOrders(ctx, { scope, branch, supplier, items }) {
  const notes = [];
  let chosen = null;
  if (supplier) {
    chosen = await resolve(q.findSuppliers, scope, supplier, 'Supplier', notes);
    if (!chosen) return { drafts: [], notes };
  }

  let wanted;
  if (items) {
    const branchId = branch?.uuid || (ctx.branches.length === 1 ? ctx.branches[0].uuid : null);
    if (!branchId) return { drafts: [], notes: ['Which branch is the order for? Ask the user.'] };
    const named = await namedItems(scope, items, notes);
    const position = named.length ? await q.stockPosition(scope, { day: ctx.day, productIds: named.map((i) => i.product_id) }) : [];
    wanted = named.map((i) => {
      const stock = position.find((p) => p.product_id === i.product_id && p.branch_id === branchId);
      return { ...i, branch_id: branchId, on_hand: stock?.on_hand ?? 0, per_day: stock?.per_day ?? 0 };
    });
  } else {
    wanted = reorderPlan(await q.stockPosition(scope, { day: ctx.day }))
      .filter((s) => s.suggested_order > 0)
      .map((s) => ({ branch_id: s.branch_id, product_id: s.product_id, product: s.product, quantity: s.suggested_order, on_hand: s.on_hand, per_day: s.per_day }));
    if (!wanted.length) notes.push('Nothing needs to be ordered right now.');
  }
  if (!wanted.length) return { drafts: [], notes };

  const history = await q.lastPurchases(scope, {
    productIds: [...new Set(wanted.map((w) => w.product_id))],
    supplierId: chosen && items ? chosen.id : null,
  });
  const unknown = [];
  const lines = [];
  for (const w of wanted) {
    const past = history.filter((h) => h.product_id === w.product_id);
    const last = past.find((h) => h.branch_id === w.branch_id) || past.sort((a, b) => new Date(b.purchased_at) - new Date(a.purchased_at))[0];
    if (!last || !(last.unit_cost > 0)) unknown.push(w.product);
    else if (!chosen || last.supplier_id === chosen.id) lines.push({ ...w, ...last, branch_id: w.branch_id });
  }
  if (unknown.length) {
    notes.push(`No earlier purchase${chosen && items ? ` from ${chosen.name}` : ''}, so no price is known for: ${[...new Set(unknown)].slice(0, 8).join(', ')}. Order these on the Purchases page.`);
  }
  if (chosen && !lines.length && !unknown.length) notes.push(`Nothing from ${chosen.name} needs to be ordered right now.`);

  return {
    notes,
    drafts: group(lines, (l) => `${l.branch_id}|${l.supplier_id}`).map((rows) => ({
      type: 'purchase_order',
      branchIds: [rows[0].branch_id],
      subject: `purchase_order|${rows[0].branch_id}|${rows[0].supplier_id}`,
      payload: {
        branch_id: rows[0].branch_id,
        supplier_id: rows[0].supplier_id,
        supplier: rows[0].supplier,
        lines: rows.map((r) => ({
          product_id: r.product_id, product: r.product, quantity: r.quantity, unit_cost: r.unit_cost,
          selling_price: r.selling_price || 0, min_price: r.min_price || 0, last_price: r.last_price || 0,
          on_hand: r.on_hand, per_day: r.per_day,
        })),
      },
    })),
  };
}

/** One transfer per pair of branches. `branch` receives the goods. */
async function transfers(ctx, { scope, branch, from, items }) {
  const notes = [];
  let moves;
  if (items) {
    if (!branch || !from) return { drafts: [], notes: ['Which branch sends and which one receives the goods? Ask the user.'] };
    moves = (await namedItems(scope, items, notes)).map((i) => ({ ...i, to: branch.uuid, from: from.uuid }));
  } else {
    // Donors are looked for in every branch the user may see, also when one branch is selected
    const everywhere = { businessId: ctx.businessId, branchIds: ctx.accessibleBranchIds };
    moves = reorderPlan(await q.stockPosition(everywhere, { day: ctx.day }))
      .filter((s) => s.donor && s.suggested_order > 0 && (!branch || s.branch_id === branch.uuid) && (!from || s.donor.branch_id === from.uuid))
      .map((s) => ({ product_id: s.product_id, product: s.product, quantity: Math.min(s.suggested_order, s.donor.spare), to: s.branch_id, from: s.donor.branch_id }));
    if (!moves.length) notes.push('No branch has spare stock of the products that are running low.');
  }
  if (moves.some((m) => m.to === m.from)) return { drafts: [], notes: ['The two branches must be different.'] };
  if (!moves.length) return { drafts: [], notes };

  const stock = await q.batches(
    { businessId: ctx.businessId, branchIds: [...new Set(moves.map((m) => m.from))] },
    { day: ctx.day, expired: false, productIds: [...new Set(moves.map((m) => m.product_id))] },
  );
  // Two branches may need the same batch: what is promised to one is not offered to the next
  const drafts = [];
  for (const rows of group(moves, (m) => `${m.from}|${m.to}`)) {
    const lines = [];
    for (const m of rows) {
      const own = stock.filter((b) => b.branch_id === m.from && b.product_id === m.product_id);
      const got = fromBatches(own, m.quantity);
      for (const l of got.lines) own.find((b) => b.stock_id === l.stock_id).available = round2(own.find((b) => b.stock_id === l.stock_id).available - l.quantity);
      if (got.missing > 0) notes.push(`${m.product}: ${ctx.branchName(m.from)} has only ${round2(m.quantity - got.missing)} of ${m.quantity}.`);
      lines.push(...got.lines);
    }
    if (!lines.length) continue;
    drafts.push({
      type: 'stock_transfer',
      branchIds: [rows[0].from, rows[0].to],
      subject: `stock_transfer|${rows[0].from}|${rows[0].to}`,
      payload: { branch_id: rows[0].to, from_branch_id: rows[0].from, lines },
    });
  }
  return { drafts, notes };
}

/** One write-off per branch, only for batches that have expired. */
async function writeOffs(ctx, { scope, items }) {
  const notes = [];
  const named = items ? await namedItems(scope, items, notes) : null;
  if (named && !named.length) return { drafts: [], notes };
  const expired = await q.batches(scope, { day: ctx.day, expired: true, productIds: named ? named.map((n) => n.product_id) : null });
  const branches = group(expired, (b) => b.branch_id);
  if (!branches.length) notes.push('There is no expired stock. Only expired stock can be written off here.');
  if (named && branches.length > 1) return { drafts: [], notes: ['Which branch? Ask the user.'] };
  return {
    notes,
    drafts: branches.map((rows) => ({
      type: 'expired_write_off',
      branchIds: [rows[0].branch_id],
      subject: `expired_write_off|${rows[0].branch_id}`,
      payload: {
        branch_id: rows[0].branch_id,
        lines: named
          ? named.flatMap((n) => fromBatches(rows.filter((b) => b.product_id === n.product_id), n.quantity).lines)
          : rows.flatMap((b) => fromBatches([b], b.available).lines),
      },
    })).filter((d) => d.payload.lines.length),
  };
}

const BUILDERS = { purchase_order: purchaseOrders, stock_transfer: transfers, expired_write_off: writeOffs };

/** @returns {Promise<{ drafts: object[], notes: string[] }>} */
const buildDrafts = (ctx, type, input) => BUILDERS[type](ctx, input);

module.exports = { buildDrafts, amountOf, fromBatches, round2, round3 };
