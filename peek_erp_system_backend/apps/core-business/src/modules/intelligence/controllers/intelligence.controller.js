'use strict';

const Joi = require('joi');
const ApiError = require('../../../utils/ApiError');
const ApiResponse = require('../../../utils/ApiResponse');
const logger = require('../../../globals/logger');
const { LIMITS, CATALOG } = require('../config');
const gateway = require('../gateway');
const providerSettings = require('../gateway/settings.service');
const repo = require('../repositories/ai.repository');
const { ask, questions } = require('../assistant/chat.service');
const { buildContext, interfaceLanguage } = require('../assistant/context');
const { savePreferences } = require('../data/directory');
const { getSignals } = require('../recommendations/signals');
const actions = require('../actions/service');
const { TYPES, mayPrepare } = require('../actions/types');
const { allowRequest } = require('../safety/limits');
const { t } = require('../locales');
const { explain, guide, SCREENS } = require('../explain/service');
const { stockPlan } = require('../recommendations/stockPlan');
const { mayUse } = require('../tools');
const { isIsoDay } = require('../tools/periods');

const uuid = Joi.string().guid();
const day = Joi.string().custom((v, h) => (isIsoDay(v) ? v : h.error('any.invalid')));
const schemas = {
  chat: Joi.object({
    message: Joi.string().trim().min(1).max(LIMITS.maxQuestionChars).required(),
    conversation_id: uuid.allow(null),
    context: Joi.object({ branch_id: uuid.allow(null) }).default({}),
  }),
  id: Joi.object({ id: uuid.required() }),
  branch: Joi.object({ branch_id: uuid.allow('') }).unknown(true),
  list: Joi.object({
    limit: Joi.number().integer().min(1).max(100).default(30),
    offset: Joi.number().integer().min(0).default(0),
  }).unknown(true),
  usage: Joi.object({ days: Joi.number().integer().min(1).max(365).default(30) }).unknown(true),
  feedback: Joi.object({ rating: Joi.string().valid('up', 'down').required(), comment: Joi.string().max(500).allow('', null) }),
  preferences: Joi.object({
    language: Joi.string().valid('Auto', 'English', 'Tamil', 'Sinhala'),
    style: Joi.string().valid('Short', 'Detailed'),
  }).min(1),
  actions: Joi.object({
    ids: Joi.string().max(2000),
    open: Joi.boolean(),
  }).unknown(true),
  prepare: Joi.object({ type: Joi.string().valid(...Object.keys(TYPES)).required(), branch_id: uuid.allow(null) }),
  approve: Joi.object({
    lines: Joi.array().max(200).items(
      Joi.object({ index: Joi.number().integer().min(0).required(), quantity: Joi.number().min(0).max(100_000).precision(2).required() }),
    ).default([]),
  }),
  reject: Joi.object({ note: Joi.string().trim().max(300).allow('', null) }),
  provider: Joi.object({
    provider: Joi.string().valid('auto', 'none', ...Object.keys(CATALOG)).required(),
    api_key: Joi.string().trim().min(8).max(400).pattern(/^[\x21-\x7e]+$/, 'key').allow('', null),
    model: Joi.string().trim().max(100).pattern(/^[\w.:/~-]+$/, 'model name').allow('', null),
  }),
  explain: Joi.object({
    screen: Joi.string().valid(...Object.keys(SCREENS)).required(),
    section: Joi.string().pattern(/^[a-z_]{1,30}$/).allow(null),
    from: day.required(),
    to: day.required(),
    group_by: Joi.string().valid('day', 'week', 'month').default('day'),
    branch_id: uuid.allow(null).default(null),
    cached_only: Joi.boolean().default(false),
    refresh: Joi.boolean().default(false),
  }),
  status: Joi.object({ status: Joi.string().valid('open', 'done', 'dismissed').required() }),
};

function check(schema, input) {
  const { value, error } = schema.validate(input ?? {});
  if (error) throw ApiError.badRequest(error.message);
  return value;
}

const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

/**
 * Answer with server-sent events. Until the first event an error is still a normal JSON
 * response with a status code. `work` gets emit(event, data) and a signal that fires when the
 * user leaves.
 */
async function stream(res, work) {
  const abort = new AbortController();
  let open = false;
  const emit = (event, data) => {
    if (res.writableEnded || res.destroyed) return;
    if (!open) {
      open = true;
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform', // no-transform keeps proxies from buffering to compress
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
    }
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const heartbeat = setInterval(() => open && !res.destroyed && res.write(': wait\n\n'), 10_000);
  res.on('close', () => {
    if (!res.writableEnded) abort.abort(); // the user left: stop paying for the answer
  });

  try {
    await work(emit, abort.signal);
    res.end();
  } catch (e) {
    if (!open) throw e;
    if (!(e instanceof ApiError)) logger.error(`[ai] request failed: ${e.message}`, { stack: e.stack });
    emit('error', {
      code: e.errorCode || 'AI_ERROR',
      message: e instanceof ApiError ? e.message : 'Something went wrong. Please try again.',
    });
    res.end();
  } finally {
    clearInterval(heartbeat);
  }
}

/**
 * Events: meta, status, block, delta, replace, done, error. `replace` means: discard the text
 * shown so far and show this instead.
 */
async function chat(req, res) {
  const { message, conversation_id: conversationId, context } = check(schemas.chat, req.body);
  await stream(res, (emit, signal) => ask(req, { message, conversationId, branchId: context.branch_id }, emit, signal));
}

/** Explain a screen. Events: start, delta, done, error. */
async function explainScreen(req, res) {
  const { branch_id: branchId, ...wanted } = check(schemas.explain, req.body);
  if (wanted.to < wanted.from) throw ApiError.badRequest('The period ends before it starts');
  const ctx = await actionContext(req, branchId);
  await stream(res, (emit, signal) => explain(ctx, wanted, emit, signal));
}

/** What each chart shows, in the user's language. */
async function explainGuide(req, res) {
  const ctx = await buildContext(req);
  return ApiResponse.success(res, 'Guide', guide(interfaceLanguage(ctx.settings)));
}

/** What to do with the stock today, worked out with fixed rules. */
async function inventoryPlan(req, res) {
  const { branch_id: branchId } = check(schemas.branch, req.query);
  const ctx = await actionContext(req, branchId || null);
  if (!mayUse({ permissions: ['RETAIL:CURRENT_STOCK'] }, ctx.permissions)) throw ApiError.forbidden('You are not permitted to see stock');
  const lang = interfaceLanguage(ctx.settings);
  const items = await stockPlan(ctx);
  return ApiResponse.success(res, 'Stock plan', {
    as_of: ctx.day,
    items: items.map(({ lost_per_day: lost, ...i }) => ({
      ...i,
      action: i.action && mayPrepare(ctx.permissions, i.action) ? i.action : null,
      title: t(lang, `stock_plan.${i.kind}.title`, i, ctx.currency),
      text: t(lang, `stock_plan.${i.kind}.text`, i, ctx.currency) + (lost > 0 ? ` ${t(lang, 'stock_plan.lost', { lost }, ctx.currency)}` : ''),
    })),
  });
}

/** What the screen needs before the first question. */
async function status(req, res) {
  const ctx = await buildContext(req);
  const provider = await gateway.getProvider(ctx);
  const lang = interfaceLanguage(ctx.settings);
  const used = await repo.tokensThisMonth(ctx);
  const limit = ctx.settings.monthlyTokenLimit;
  return ApiResponse.success(res, 'AI assistant status', {
    enabled: ctx.settings.enabled,
    explanations_available: Boolean(provider),
    language: ctx.settings.language,
    style: ctx.settings.style,
    branches: ctx.branches,
    currency: ctx.currency,
    questions: questions(ctx, lang),
    reports: Object.values(t(lang, 'reports')),
    monthly_limit: { tokens: limit, used_pct: limit ? Math.min(100, Math.round((used / limit) * 100)) : null },
  });
}

async function preferences(req, res) {
  const wanted = check(schemas.preferences, req.body);
  await savePreferences(req.user.business_id, req.user.user_uuid, wanted);
  return ApiResponse.success(res, 'Saved', wanted);
}

async function listConversations(req, res) {
  const ctx = { businessId: req.user.business_id, userId: req.user.user_uuid };
  return ApiResponse.success(res, 'Conversations', await repo.listConversations(ctx, check(schemas.list, req.query)));
}

async function getConversation(req, res) {
  const ctx = { businessId: req.user.business_id, userId: req.user.user_uuid };
  const { id } = check(schemas.id, req.params);
  const conversation = await repo.findConversation(ctx, id);
  if (!conversation) throw ApiError.notFound('Conversation not found');
  const messages = await repo.listMessages(ctx, id);
  return ApiResponse.success(res, 'Conversation', {
    ...conversation,
    messages: messages.map(({ metadata, ...m }) => {
      const { calls: _calls, ...shown } = metadata || {};
      return { ...m, ...shown };
    }),
  });
}

async function deleteConversation(req, res) {
  const ctx = { businessId: req.user.business_id, userId: req.user.user_uuid };
  const { id } = check(schemas.id, req.params);
  if (!(await repo.deleteConversation(ctx, id))) throw ApiError.notFound('Conversation not found');
  return ApiResponse.success(res, 'Conversation deleted', { id });
}

async function messageFeedback(req, res) {
  const ctx = { businessId: req.user.business_id, userId: req.user.user_uuid };
  const { id } = check(schemas.id, req.params);
  if (!(await repo.saveFeedback(ctx, id, check(schemas.feedback, req.body)))) {
    throw ApiError.notFound('Message not found');
  }
  return ApiResponse.success(res, 'Thank you for the feedback', { id });
}

async function insights(req, res) {
  const { branch_id: branchId } = check(schemas.branch, req.query);
  const ctx = await buildContext(req, { branchId: branchId || null });
  if (!ctx.settings.enabled) throw new ApiError(403, 'AI_DISABLED', 'The AI assistant is switched off for this business');
  const lang = interfaceLanguage(ctx.settings);
  const rows = await repo.syncRecommendations(ctx, await getSignals(ctx));
  return ApiResponse.success(res, 'Insights', {
    as_of: ctx.day,
    branch: ctx.selectedBranch?.name || null,
    items: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      category: r.category,
      priority: r.priority,
      status: r.status,
      branch: r.branch_id ? ctx.branchName(r.branch_id) : null,
      first_seen: r.created_at,
      can_prepare_order: ['out_of_stock', 'runs_out'].includes(r.kind) && mayPrepare(ctx.permissions, 'purchase_order'),
      branch_id: r.branch_id,
      text: t(lang, `signals.${r.kind}`, r.params, ctx.currency),
    })),
  });
}

async function recommendationFeedback(req, res) {
  const { id } = check(schemas.id, req.params);
  const { status: wanted } = check(schemas.status, req.body);
  const ctx = await buildContext(req);
  // Only findings the caller can see: recompute them rather than trusting the id
  const visible = new Set();
  for (const branch of [null, ...ctx.branches]) {
    const scope = branch ? { businessId: ctx.businessId, branchIds: [branch.uuid] } : ctx.scope;
    for (const s of await getSignals({ ...ctx, scope })) visible.add(s.key);
  }
  const rows = await repo.setRecommendationStatus(ctx, id, wanted, [...visible]);
  if (!rows) throw ApiError.notFound('Recommendation not found');
  return ApiResponse.success(res, 'Saved', { id, status: rows.status });
}

async function usage(req, res) {
  const { days } = check(schemas.usage, req.query);
  // Usage covers the whole business
  if (req.user.branch_scope) throw ApiError.forbidden('Usage is available to business-wide users only');
  const ctx = await buildContext(req);
  const [report, month] = await Promise.all([repo.usageReport(ctx, days), repo.tokensThisMonth(ctx)]);
  return ApiResponse.success(res, 'AI usage', {
    days,
    ...report,
    month: { tokens: month, limit: ctx.settings.monthlyTokenLimit },
  });
}

/** The trusted context, refused when the business has switched the assistant off. */
async function actionContext(req, branchId = null) {
  const ctx = await buildContext(req, { branchId });
  if (!ctx.settings.enabled) throw new ApiError(403, 'AI_DISABLED', 'The AI assistant is switched off for this business');
  return ctx;
}

async function listActions(req, res) {
  const { ids, open } = check(schemas.actions, req.query);
  const wanted = ids ? check(Joi.array().items(uuid).max(40), ids.split(',')) : null;
  const ctx = await actionContext(req);
  return ApiResponse.success(res, 'Drafts', await actions.list(ctx, interfaceLanguage(ctx.settings), { ids: wanted, open }));
}

/** The same drafts the assistant makes, from a button: no AI involved. */
async function prepareAction(req, res) {
  const { type, branch_id: branchId } = check(schemas.prepare, req.body);
  const ctx = await actionContext(req, branchId);
  if (!allowRequest(ctx)) throw new ApiError(429, 'AI_RATE_LIMIT', 'Too many requests in a short time. Please wait a minute.');
  const { ids, notes } = await actions.prepare(ctx, type, { scope: ctx.scope, branch: ctx.selectedBranch });
  return ApiResponse.success(res, 'Drafts prepared', { ids, notes });
}

async function approveAction(req, res) {
  const { id } = check(schemas.id, req.params);
  const { lines } = check(schemas.approve, req.body);
  const result = await actions.approve(await actionContext(req), id, lines);
  return ApiResponse.success(res, 'Approved', { id, reference: result.reference });
}

async function rejectAction(req, res) {
  const { id } = check(schemas.id, req.params);
  const { note } = check(schemas.reject, req.body);
  await actions.reject(await actionContext(req), id, note);
  return ApiResponse.success(res, 'Saved', { id });
}

/** Owner only: the choice and the key apply to the whole business. */
async function providerContext(req) {
  if (req.user.branch_scope) throw ApiError.forbidden('Only business-wide users can change the AI service');
  return buildContext(req);
}

async function getProviderSettings(req, res) {
  return ApiResponse.success(res, 'AI service', await providerSettings.describe(await providerContext(req)));
}

async function saveProviderSettings(req, res) {
  const { value, error } = schemas.provider.validate(req.body ?? {});
  // Joi's own message could repeat the key
  if (error) throw ApiError.badRequest(`Check the ${error.details[0].path[0] === 'api_key' ? 'key' : error.details[0].path[0] || 'input'}`);
  const ctx = await providerContext(req);
  if (!allowRequest(ctx)) throw new ApiError(429, 'AI_RATE_LIMIT', 'Too many requests in a short time. Please wait a minute.');
  return ApiResponse.success(res, 'Saved', await providerSettings.choose(ctx, value));
}

module.exports = {
  explain: handle(explainScreen),
  guide: handle(explainGuide),
  inventoryPlan: handle(inventoryPlan),
  getProviderSettings: handle(getProviderSettings),
  saveProviderSettings: handle(saveProviderSettings),
  listActions: handle(listActions),
  prepareAction: handle(prepareAction),
  approveAction: handle(approveAction),
  rejectAction: handle(rejectAction),
  chat: handle(chat),
  status: handle(status),
  preferences: handle(preferences),
  listConversations: handle(listConversations),
  getConversation: handle(getConversation),
  deleteConversation: handle(deleteConversation),
  messageFeedback: handle(messageFeedback),
  insights: handle(insights),
  recommendationFeedback: handle(recommendationFeedback),
  usage: handle(usage),
};
