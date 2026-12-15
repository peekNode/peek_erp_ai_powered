'use strict';

/** Reads and writes of ai.actions. Every call runs inside withTenant (RLS). */

const { withTenant } = require('../db');

const COLUMNS = `id, requested_by, type, branch_ids, payload, approved_lines, amount::FLOAT AS amount, decided_by, decided_at,
  note, result, created_at, expires_at,
  CASE WHEN status = 'pending' AND expires_at <= now() THEN 'expired'
       WHEN status = 'running' AND decided_at < now() - INTERVAL '5 minutes' THEN 'unclear'
       ELSE status END AS status`;

const audit = (q, ctx, action, detail) =>
  q(
    `INSERT INTO ai.audit_logs (business_id, user_id, action, detail) VALUES (:businessId, :userId, :action, :detail)`,
    { businessId: ctx.businessId, userId: ctx.userId, action, detail: JSON.stringify(detail) },
  );

module.exports = {
  countPending: (ctx) =>
    withTenant(ctx, async (q) => {
      const [row] = await q(
        `SELECT COUNT(*)::INT AS count FROM ai.actions
          WHERE requested_by = :userId AND status = 'pending' AND expires_at > now()`,
        { userId: ctx.userId },
      );
      return row.count;
    }),

  /**
   * Save drafts. An identical open draft is returned instead of a second one, and a new
   * draft for the same branch and supplier replaces the older one of the same person, so
   * asking twice cannot lead to ordering twice.
   */
  save: (ctx, drafts, { conversationId, expiryHours }) =>
    withTenant(ctx, async (q) => {
      const ids = [];
      for (const d of drafts) {
        const [same] = await q(
          `SELECT id FROM ai.actions WHERE fingerprint = :fingerprint AND requested_by = :userId AND status = 'pending' AND expires_at > now() LIMIT 1`,
          { fingerprint: d.fingerprint, userId: ctx.userId },
        );
        if (same) {
          ids.push(same.id);
          continue;
        }
        await q(
          `UPDATE ai.actions SET status = 'replaced', decided_at = now()
            WHERE subject = :subject AND requested_by = :userId AND status = 'pending'`,
          { subject: d.subject, userId: ctx.userId },
        );
        const [row] = await q(
          `INSERT INTO ai.actions (business_id, conversation_id, requested_by, type, branch_ids, payload, amount, fingerprint, subject, expires_at)
           VALUES (:businessId, (SELECT id FROM ai.conversations WHERE id = :conversationId), :userId, :type,
                   ARRAY[:branchIds]::UUID[], :payload, :amount, :fingerprint, :subject, now() + make_interval(hours => :expiryHours))
           RETURNING id`,
          {
            businessId: ctx.businessId, conversationId: conversationId || null, userId: ctx.userId, type: d.type,
            branchIds: d.branchIds, payload: JSON.stringify(d.payload), amount: d.amount, fingerprint: d.fingerprint,
            subject: d.subject, expiryHours,
          },
        );
        ids.push(row.id);
        await audit(q, ctx, 'action.prepare', { id: row.id, type: d.type, amount: d.amount });
      }
      return ids;
    }),

  /** Rows the caller may see: their own, and those inside their branches when they are an approver. */
  list: (ctx, { ids = null, open = null, types, limit }) =>
    withTenant(ctx, (q) =>
      q(
        `SELECT ${COLUMNS} FROM ai.actions
          WHERE (requested_by = :userId OR (type IN (:types) ${ctx.accessibleBranchIds ? 'AND branch_ids <@ ARRAY[:branchIds]::UUID[]' : ''}))
            ${ids ? 'AND id IN (:ids)' : ''}
            ${open === true ? "AND status = 'pending' AND expires_at > now()" : ''}
            ${open === false ? "AND status <> 'replaced' AND NOT (status = 'pending' AND expires_at > now())" : ''}
          ORDER BY COALESCE(decided_at, created_at) DESC, amount DESC LIMIT :limit`,
        { userId: ctx.userId, types: types.length ? types : [''], branchIds: ctx.accessibleBranchIds, ids, limit },
      ),
    ),

  /** Was a draft for the same branch and supplier carried out after this one was prepared? */
  overtaken: (ctx, id) =>
    withTenant(ctx, async (q) => {
      const rows = await q(
        `SELECT 1 FROM ai.actions mine JOIN ai.actions other ON other.subject = mine.subject AND other.id <> mine.id
          WHERE mine.id = :id AND other.status IN ('running', 'done') AND other.decided_at > mine.created_at LIMIT 1`,
        { id },
      );
      return rows.length > 0;
    }),

  /** Only one caller can win this: the second click, or the second approver, gets null. */
  claim: (ctx, id, lines) =>
    withTenant(ctx, async (q) => {
      const rows = await q(
        `UPDATE ai.actions SET status = 'running', decided_by = :userId, decided_at = now(), approved_lines = :lines
          WHERE id = :id AND status = 'pending' AND expires_at > now() RETURNING fingerprint`,
        { id, userId: ctx.userId, lines: JSON.stringify(lines) },
      );
      if (rows.length) {
        // The same draft from a colleague must not be carried out a second time
        await q(
          `UPDATE ai.actions SET status = 'replaced', decided_at = now() WHERE fingerprint = :fingerprint AND status = 'pending'`,
          rows[0],
        );
        await audit(q, ctx, 'action.approve', { id });
      }
      return rows.length > 0;
    }),

  finish: (ctx, id, status, result) =>
    withTenant(ctx, async (q) => {
      await q(`UPDATE ai.actions SET status = :status, result = :result WHERE id = :id AND status = 'running'`, {
        id, status, result: JSON.stringify(result),
      });
      await audit(q, ctx, `action.${status}`, { id, ...result });
    }),

  close: (ctx, id, status, note) =>
    withTenant(ctx, async (q) => {
      const rows = await q(
        `UPDATE ai.actions SET status = :status, decided_by = :userId, decided_at = now(), note = :note
          WHERE id = :id AND status = 'pending' RETURNING id`,
        { id, status, userId: ctx.userId, note: note || null },
      );
      if (rows.length) await audit(q, ctx, `action.${status}`, { id, note: note || undefined });
      return rows.length > 0;
    }),

  denied: (ctx, detail) => withTenant(ctx, (q) => audit(q, ctx, 'action.denied', detail)),
};
