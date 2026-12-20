'use strict';

/**
 * Actions with approval:
 *   prepare (AI, button)  → a pending draft, nothing else happens
 *   approve (person only) → permission → branches → stock and supplier checked again → claim → run
 *
 * approve() is reachable from one HTTP route only. No AI tool calls it.
 */

const crypto = require('crypto');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const notifications = require('../../notifications/services/internal.notification.service');
const { ACTIONS } = require('../config');
const repo = require('../repositories/actions.repository');
const { clearToolCache } = require('../tools/cache');
const { t, label } = require('../locales');
const { redact } = require('../safety/redact');
const { TYPES, mayPrepare, mayApprove, changed } = require('./types');
const { buildDrafts, amountOf, round2, round3 } = require('./drafts');

const within = (ctx, branchIds) =>
  !ctx.accessibleBranchIds || branchIds.every((id) => ctx.accessibleBranchIds.includes(id));

/**
 * @param {object} ctx    from assistant/context.js
 * @param {string} type
 * @param {{ scope, branch, from, supplier, items }} input  branches already checked against ctx
 */
async function prepare(ctx, type, input) {
  if (!TYPES[type] || !mayPrepare(ctx.permissions, type)) {
    await repo.denied(ctx, { step: 'prepare', type });
    throw ApiError.forbidden('You are not permitted to prepare this');
  }
  const { drafts, notes } = await buildDrafts(ctx, type, input);

  const usable = drafts.filter((d) => within(ctx, d.branchIds)).map((d) => {
    const lines = d.payload.lines.slice(0, ACTIONS.maxLines);
    if (lines.length < d.payload.lines.length) notes.push(`Only the first ${ACTIONS.maxLines} products are included per draft.`);
    const payload = { ...d.payload, lines };
    return {
      ...d,
      payload,
      amount: amountOf(lines),
      fingerprint: crypto
        .createHash('sha256')
        .update(JSON.stringify([d.subject, lines.map((l) => [l.stock_id || l.product_id, l.quantity, l.unit_cost])]))
        .digest('hex'),
    };
  }).sort((a, b) => b.amount - a.amount);

  const kept = usable.slice(0, ACTIONS.maxDrafts);
  if (usable.length > kept.length) notes.push(`${usable.length - kept.length} smaller drafts were left out. Ask again for one branch.`);
  if (kept.length && (await repo.countPending(ctx)) + kept.length > ACTIONS.maxPendingPerUser) {
    throw new ApiError(409, 'TOO_MANY_DRAFTS', 'Too many drafts are waiting. Approve or cancel some first.');
  }
  const ids = kept.length ? await repo.save(ctx, kept, { conversationId: ctx.conversationId, expiryHours: ACTIONS.expiryHours }) : [];
  return { ids, drafts: kept, notes: [...new Set(notes)] };
}

const approverTypes = (ctx) => Object.keys(TYPES).filter((type) => mayApprove(ctx.permissions, type));

async function list(ctx, lang, { ids, open, limit = 100 }) {
  const rows = await repo.list(ctx, { ids, open, limit, types: approverTypes(ctx) });
  return rows.map((r) => view(ctx, lang, r));
}

async function get(ctx, id) {
  const [row] = await repo.list(ctx, { ids: [id], limit: 1, types: approverTypes(ctx) });
  if (!row) throw ApiError.notFound('This draft was not found');
  return row;
}

/** What the screen shows. Labels in the user's language, ids of records left out. */
function view(ctx, lang, r) {
  const p = r.payload;
  const type = TYPES[r.type];
  const lines = r.approved_lines || p.lines;
  return {
    id: r.id,
    type: r.type,
    status: r.status,
    title: t(lang, `actions.${r.type}`, {
      supplier: p.supplier,
      branch: ctx.branchName(p.branch_id),
      from: p.from_branch_id && ctx.branchName(p.from_branch_id),
    }),
    effect: t(lang, `actions.${r.type}_effect`),
    amount: r.amount && round2(lines.reduce((s, l) => s + l.quantity * l.unit_cost, 0)),
    columns: type.columns.split(' ').map((c) => {
      const [key, format = 'text'] = c.split(':');
      return { key, format, label: label(lang, key) };
    }),
    quantity_label: label(lang, 'quantity'),
    // `index` is the position in the draft as prepared, so corrections name the right line
    lines: lines.map(({ stock_id: _s, product_id: _p, selling_price: _a, min_price: _b, last_price: _c, ...l }, index) => ({ index, ...l })),
    requested_by: ctx.staffName(r.requested_by),
    decided_by: r.decided_by ? ctx.staffName(r.decided_by) : null,
    decided_at: r.decided_at,
    created_at: r.created_at,
    expires_at: r.expires_at,
    note: r.note,
    reference: r.result?.reference || null,
    error: r.result?.error || null,
    can_approve: r.status === 'pending' && mayApprove(ctx.permissions, r.type) && within(ctx, r.branch_ids),
    can_cancel: r.status === 'pending' && r.requested_by === ctx.userId,
  };
}

/** The approver may lower, raise or remove quantities. Nothing else can be changed. */
function correctedLines(lines, corrections = []) {
  const byIndex = new Map(corrections.map((c) => [c.index, c.quantity]));
  for (const index of byIndex.keys()) if (!lines[index]) throw ApiError.badRequest('Unknown line');
  const out = lines
    .map((l, i) => (byIndex.has(i) ? { ...l, quantity: round3(byIndex.get(i)) } : l))
    .filter((l) => l.quantity > 0);
  if (!out.length) throw ApiError.badRequest('Nothing is left to approve. Reject the draft instead.');
  return out;
}

// Document numbers are counted up, so two approvals at the same moment would get the same one
const queues = new Map();
function inTurn(businessId, job) {
  const next = (queues.get(businessId) || Promise.resolve()).then(job, job);
  const settled = next.catch(() => {}).then(() => queues.get(businessId) === settled && queues.delete(businessId));
  queues.set(businessId, settled);
  return next;
}

async function approve(ctx, id, corrections) {
  const row = await get(ctx, id);
  if (!mayApprove(ctx.permissions, row.type) || !within(ctx, row.branch_ids)) {
    await repo.denied(ctx, { step: 'approve', id, type: row.type });
    throw ApiError.forbidden('You are not permitted to approve this');
  }
  if (row.status !== 'pending') throw notOpen(row.status);
  const type = TYPES[row.type];
  const lines = correctedLines(row.payload.lines, corrections);

  return inTurn(ctx.businessId, async () => {
    // Two people may have prepared the same order with different quantities
    if (await repo.overtaken(ctx, id)) {
      throw changed('A draft for the same branch was approved in the meantime. Prepare this one again, so that it is taken into account.');
    }
    await type.check(ctx, row.payload, lines);
    if (!(await repo.claim(ctx, id, lines))) throw notOpen();

    let result;
    try {
      result = await type.run(ctx, row.payload, lines);
    } catch (e) {
      logger.error(`[ai] action ${id} (${row.type}) failed: ${e.message}`);
      const error = e instanceof ApiError ? e.message : 'It could not be carried out. Nothing was changed.';
      await repo.finish(ctx, id, 'failed', { error: error.slice(0, 300) });
      throw e instanceof ApiError ? e : new ApiError(500, 'ACTION_FAILED', error);
    }
    clearToolCache(); // stock and orders are different now
    await repo
      .finish(ctx, id, 'done', result)
      .catch((e) => logger.error(`[ai] action ${id} was carried out as ${result.reference} but not recorded: ${e.message}`));
    tellRequester(ctx, row, `approved (${result.reference})`);
    return result;
  });
}

/** An approver rejects; the person who asked can take their own draft back. */
async function reject(ctx, id, note) {
  const row = await get(ctx, id);
  const approver = mayApprove(ctx.permissions, row.type) && within(ctx, row.branch_ids);
  const own = row.requested_by === ctx.userId;
  if (!own && !approver) throw ApiError.forbidden('You are not permitted to reject this');
  if (!(await repo.close(ctx, id, own ? 'cancelled' : 'rejected', note && redact(note)))) throw notOpen();
  if (!own) tellRequester(ctx, row, `rejected${note ? `: ${redact(note)}` : ''}`);
}

const notOpen = (status) =>
  status === 'expired'
    ? changed('This draft is too old. Prepare it again so that it uses current stock and prices.')
    : new ApiError(409, 'ACTION_CLOSED', 'This draft has already been decided.');

function tellRequester(ctx, row, what) {
  if (row.requested_by === ctx.userId) return;
  const title = t('en', `actions.${row.type}`, {
    supplier: row.payload.supplier,
    branch: ctx.branchName(row.payload.branch_id),
    from: row.payload.from_branch_id && ctx.branchName(row.payload.from_branch_id),
  });
  notifications._sendToUser(row.requested_by, 'Your draft was decided', `${title}: ${what}`, {
    type: 'INVENTORY', priority: 'INFO', contextType: 'INVENTORY',
  });
}

module.exports = { prepare, list, approve, reject, correctedLines };
