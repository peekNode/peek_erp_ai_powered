'use strict';

/** All reads and writes of the `ai` schema. Every call runs inside withTenant (RLS). */

const { withTenant } = require('../db');

const json = (v) => JSON.stringify(v ?? {});

module.exports = {
  createConversation: (ctx, title) =>
    withTenant(ctx, async (q) => {
      const branchId = ctx.selectedBranch?.uuid || null;
      const [row] = await q(
        `INSERT INTO ai.conversations (business_id, user_id, title, context_type, branch_id)
         VALUES (:businessId, :userId, :title, :type, :branchId) RETURNING id, title`,
        { businessId: ctx.businessId, userId: ctx.userId, title, type: branchId ? 'branch' : 'business', branchId },
      );
      return row;
    }),

  findConversation: (ctx, id) =>
    withTenant(ctx, async (q) => {
      const [row] = await q(
        `SELECT id, title, branch_id, created_at, updated_at FROM ai.conversations WHERE id = :id AND status = 'active'`,
        { id },
      );
      return row || null;
    }),

  listConversations: (ctx, { limit, offset }) =>
    withTenant(ctx, (q) =>
      q(
        `SELECT id, title, branch_id, updated_at FROM ai.conversations WHERE status = 'active'
          ORDER BY updated_at DESC LIMIT :limit OFFSET :offset`,
        { limit, offset },
      ),
    ),

  deleteConversation: (ctx, id) =>
    withTenant(ctx, async (q) => {
      const rows = await q('DELETE FROM ai.conversations WHERE id = :id RETURNING id', { id });
      if (rows.length) {
        await q(
          `INSERT INTO ai.audit_logs (business_id, user_id, action, detail)
           VALUES (:businessId, :userId, 'conversation.delete', :detail)`,
          { businessId: ctx.businessId, userId: ctx.userId, detail: json({ id }) },
        );
      }
      return rows.length > 0;
    }),

  listMessages: (ctx, conversationId, limit = 200) =>
    withTenant(ctx, (q) =>
      q(
        `SELECT * FROM (SELECT id, role, content, metadata, created_at FROM ai.messages
                         WHERE conversation_id = :conversationId ORDER BY created_at DESC LIMIT :limit) m
          ORDER BY created_at`,
        { conversationId, limit },
      ),
    ),

  /** Save one question with its answer, tool log and usage in a single transaction. */
  saveTurn: (ctx, { conversationId, question, answer, metadata, tools, usage }) =>
    withTenant(ctx, async (q) => {
      const base = { businessId: ctx.businessId, userId: ctx.userId, conversationId };
      await q(
        `INSERT INTO ai.messages (conversation_id, business_id, role, content)
         VALUES (:conversationId, :businessId, 'user', :question)`,
        { ...base, question },
      );
      const [message] = await q(
        `INSERT INTO ai.messages (conversation_id, business_id, role, content, metadata, token_usage)
         VALUES (:conversationId, :businessId, 'assistant', :answer, :metadata, :tokens) RETURNING id`,
        { ...base, answer, metadata: json(metadata), tokens: json(usage.tokens) },
      );
      for (const t of tools) {
        await q(
          `INSERT INTO ai.tool_executions
             (conversation_id, business_id, user_id, tool_name, arguments, result_summary, status, execution_time_ms)
           VALUES (:conversationId, :businessId, :userId, :name, :args, :summary, :status, :ms)`,
          { ...base, name: t.name.slice(0, 60), args: json(t.args), summary: json(t.summary), status: t.status, ms: t.ms },
        );
      }
      for (const t of tools.filter((x) => x.status === 'denied')) {
        await q(
          `INSERT INTO ai.audit_logs (business_id, user_id, action, detail)
           VALUES (:businessId, :userId, 'tool.denied', :detail)`,
          { ...base, detail: json({ tool: t.name, args: t.args }) },
        );
      }
      await q(
        `INSERT INTO ai.usage_logs (business_id, user_id, conversation_id, provider, model, feature, status,
                                    input_tokens, cached_input_tokens, output_tokens, estimated_cost, response_time_ms)
         VALUES (:businessId, :userId, :conversationId, :provider, :model, 'chat', :status, :input, :cached, :output, :cost, :ms)`,
        {
          ...base,
          provider: usage.provider,
          model: usage.model,
          status: usage.status,
          input: usage.tokens.input + usage.tokens.cacheWrite + usage.tokens.cached,
          cached: usage.tokens.cached,
          output: usage.tokens.output,
          cost: usage.cost,
          ms: usage.ms,
        },
      );
      await q('UPDATE ai.conversations SET updated_at = now() WHERE id = :conversationId', base);
      return message.id;
    }),

  /** Usage of a feature that is not a conversation. */
  saveUsage: (ctx, usage) =>
    withTenant(ctx, (q) =>
      q(
        `INSERT INTO ai.usage_logs (business_id, user_id, provider, model, feature, status,
                                    input_tokens, cached_input_tokens, output_tokens, estimated_cost, response_time_ms)
         VALUES (:businessId, :userId, :provider, :model, :feature, :status, :input, :cached, :output, :cost, :ms)`,
        {
          businessId: ctx.businessId, userId: ctx.userId, provider: usage.provider, model: usage.model, feature: usage.feature,
          status: usage.status, input: usage.tokens.input + usage.tokens.cacheWrite + usage.tokens.cached,
          cached: usage.tokens.cached, output: usage.tokens.output, cost: usage.cost, ms: usage.ms,
        },
      ),
    ),

  findExplanation: (ctx, key) =>
    withTenant(ctx, async (q) => (await q('SELECT text, created_at FROM ai.explanations WHERE cache_key = :key', { key }))[0] || null),

  saveExplanation: (ctx, key, text) =>
    withTenant(ctx, async (q) => {
      const [row] = await q(
        `INSERT INTO ai.explanations (business_id, cache_key, text) VALUES (:businessId, :key, :text)
         ON CONFLICT (business_id, cache_key) DO UPDATE SET text = EXCLUDED.text, created_at = now() RETURNING created_at`,
        { businessId: ctx.businessId, key, text },
      );
      return row;
    }),

  saveFeedback: (ctx, messageId, { rating, comment }) =>
    withTenant(ctx, async (q) => {
      const rows = await q(
        `INSERT INTO ai.feedback (business_id, user_id, message_id, rating, comment)
         SELECT :businessId, :userId, m.id, :rating, :comment FROM ai.messages m
          WHERE m.id = :messageId AND m.role = 'assistant'
         ON CONFLICT (message_id, user_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment
         RETURNING id`,
        { businessId: ctx.businessId, userId: ctx.userId, messageId, rating, comment: comment || null },
      );
      return rows.length > 0;
    }),

  /** Tokens used by the business this calendar month (shop time). */
  tokensThisMonth: (ctx) =>
    withTenant(ctx, async (q) => {
      const [row] = await q(
        `SELECT COALESCE(SUM(input_tokens + output_tokens), 0)::BIGINT AS tokens FROM ai.usage_logs
          WHERE created_at >= DATE_TRUNC('month', now() AT TIME ZONE :tz) AT TIME ZONE :tz`,
        { tz: ctx.timezone },
      );
      return Number(row.tokens);
    }),

  usageReport: (ctx, days) =>
    withTenant(ctx, async (q) => {
      const since = "created_at >= now() - make_interval(days => :days)";
      const [totals] = await q(
        `SELECT COUNT(*)::INT AS questions, COUNT(DISTINCT conversation_id)::INT AS conversations,
                COALESCE(SUM(input_tokens), 0)::INT AS input_tokens,
                COALESCE(SUM(cached_input_tokens), 0)::INT AS cached_input_tokens,
                COALESCE(SUM(output_tokens), 0)::INT AS output_tokens,
                COALESCE(SUM(estimated_cost), 0)::FLOAT AS estimated_cost,
                COUNT(*) FILTER (WHERE status = 'cached')::INT AS answered_from_cache,
                COUNT(*) FILTER (WHERE status = 'failed')::INT AS failed,
                COALESCE(ROUND(AVG(response_time_ms) FILTER (WHERE status = 'success')), 0)::INT AS average_response_ms
           FROM ai.usage_logs WHERE ${since}`,
        { days },
      );
      const daily = await q(
        `SELECT (created_at AT TIME ZONE :tz)::DATE::TEXT AS date, COUNT(*)::INT AS questions,
                SUM(input_tokens + output_tokens)::INT AS tokens, COALESCE(SUM(estimated_cost), 0)::FLOAT AS estimated_cost
           FROM ai.usage_logs WHERE ${since} GROUP BY 1 ORDER BY 1`,
        { days, tz: ctx.timezone },
      );
      const models = await q(
        `SELECT model, COUNT(*)::INT AS questions, SUM(input_tokens + output_tokens)::INT AS tokens,
                COALESCE(SUM(estimated_cost), 0)::FLOAT AS estimated_cost
           FROM ai.usage_logs WHERE ${since} AND model IS NOT NULL GROUP BY 1 ORDER BY tokens DESC`,
        { days },
      );
      const tools = await q(
        `SELECT tool_name AS tool, COUNT(*)::INT AS calls, COUNT(*) FILTER (WHERE status <> 'success')::INT AS not_successful,
                ROUND(AVG(execution_time_ms))::INT AS average_ms
           FROM ai.tool_executions WHERE ${since} GROUP BY 1 ORDER BY calls DESC`,
        { days },
      );
      return { totals, daily, models, tools };
    }),

  /** Store current findings and return them with their id and status. */
  syncRecommendations: (ctx, findings) =>
    withTenant(ctx, async (q) => {
      const out = [];
      for (const f of findings) {
        const [row] = await q(
          `INSERT INTO ai.recommendations (business_id, branch_id, signal_key, category, kind, priority, evidence, expires_at)
           VALUES (:businessId, :branchId, :key, :category, :kind, :priority, :evidence, now() + INTERVAL '30 days')
           ON CONFLICT (business_id, signal_key) DO UPDATE
             SET priority = EXCLUDED.priority, evidence = EXCLUDED.evidence, expires_at = EXCLUDED.expires_at
           RETURNING id, status, created_at`,
          {
            businessId: ctx.businessId,
            branchId: f.branch_id,
            key: f.key,
            category: f.category,
            kind: f.kind,
            priority: f.priority,
            evidence: json(f.params),
          },
        );
        out.push({ ...f, ...row });
      }
      return out;
    }),

  /** Change the status of a finding the caller can currently see. */
  setRecommendationStatus: (ctx, id, status, visibleKeys) =>
    withTenant(ctx, async (q) => {
      const rows = await q(
        `UPDATE ai.recommendations SET status = :status, updated_by = :userId, updated_at = now()
          WHERE id = :id AND signal_key IN (:visibleKeys) RETURNING id, status`,
        { id, status, userId: ctx.userId, visibleKeys: visibleKeys.length ? visibleKeys : [''] },
      );
      return rows[0] || null;
    }),
};
