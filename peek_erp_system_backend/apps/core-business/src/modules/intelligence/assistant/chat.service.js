'use strict';

/**
 * One question, start to finish:
 *   limits → context → intent (free) → figures → cached answer? → model (with tools) → save
 *
 * Whatever goes wrong with the model, the user still gets the figures that were found.
 * Progress is reported through emit(event, data); see controllers/intelligence.controller.js.
 */

const crypto = require('crypto');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { LIMITS, CACHE } = require('../config');
const gateway = require('../gateway');
const prompts = require('../prompts');
const repo = require('../repositories/ai.repository');
const { executeTool, toolsFor } = require('../tools');
const { toUi } = require('../tools/blocks');
const { allowRequest } = require('../safety/limits');
const { redact } = require('../safety/redact');
const { t } = require('../locales');
const { buildContext, buildTurn, interfaceLanguage } = require('./context');
const { detectIntent, mentionedBranches } = require('./intent');
const TtlCache = require('./cache');

const answers = new TtlCache(500);
const NO_TOKENS = { input: 0, cached: 0, cacheWrite: 0, output: 0 };

async function ask(req, { message, conversationId, branchId }, emit, signal) {
  const started = Date.now();
  const ctx = await buildContext(req, { branchId });
  if (!ctx.settings.enabled) throw new ApiError(403, 'AI_DISABLED', 'The AI assistant is switched off for this business');
  if (!allowRequest(ctx)) throw new ApiError(429, 'AI_RATE_LIMIT', 'Too many questions in a short time. Please wait a minute.');

  let conversation = null;
  let history = [];
  if (conversationId) {
    conversation = await repo.findConversation(ctx, conversationId);
    if (!conversation) throw ApiError.notFound('Conversation not found');
    history = await repo.listMessages(ctx, conversationId, LIMITS.historyMessages);
  } else {
    conversation = await repo.createConversation(ctx, redact(message).slice(0, 80));
  }
  const lang = interfaceLanguage(ctx.settings, message);
  ctx.conversationId = conversation.id;
  emit('meta', { conversation_id: conversation.id, title: conversation.title, language: lang });

  const turn = { ctx, lang, emit, signal, tools: [], blocks: [], sources: [] };
  const intent = detectIntent(message, ctx, lastTool(history));
  const result = await answer(turn, { message, history, intent });

  const followUps = suggestions(ctx, lang, turn.sources.map((s) => s.tool));
  const metadata = {
    blocks: turn.blocks,
    sources: turn.sources,
    notice: result.notice || null,
    suggestions: followUps,
    // Enough to understand "what about yesterday?" later, without storing results twice
    calls: turn.tools.filter((x) => x.status === 'success').map((x) => ({ tool: x.name, args: x.args })),
  };
  const usage = {
    provider: result.provider || null,
    model: result.model || null,
    status: result.status,
    tokens: result.tokens || NO_TOKENS,
    cost: result.cost ?? null,
    ms: Date.now() - started,
  };
  const messageId = await repo.saveTurn(ctx, {
    conversationId: conversation.id,
    question: redact(message),
    answer: result.text,
    metadata,
    tools: turn.tools,
    usage,
  });
  emit('done', {
    message_id: messageId,
    answer: result.text,
    type: answerType(turn.blocks, result),
    notice: metadata.notice,
    sources: turn.sources,
    suggestions: followUps,
    usage: {
      input_tokens: usage.tokens.input + usage.tokens.cached + usage.tokens.cacheWrite,
      cached_input_tokens: usage.tokens.cached,
      output_tokens: usage.tokens.output,
      from_cache: result.status === 'cached',
    },
  });
}

async function answer(turn, { message, history, intent }) {
  const { ctx, lang, emit } = turn;
  const report = intent?.tool === 'get_business_report';

  // Asked about a branch outside their access: say so, rather than answering for their own
  const hidden = mentionedBranches(message, ctx.hiddenBranches);
  if (hidden.length) {
    turn.tools.push({
      name: 'branch_access', args: { branch: hidden[0].name }, status: 'denied', ms: 0, summary: { message: 'outside access' },
    });
    const text = t(lang, 'notices.no_branch_access', { branches: ctx.branches.map((b) => b.name).join(', ') });
    emit('delta', { text });
    return { text, notice: 'no_branch_access', status: 'denied' };
  }

  // A plain request for drafts needs no model: the rules work out the contents
  if (intent?.tool === 'prepare_action') {
    const { status, content, note } = await runTool(turn, intent.tool, intent.args);
    const notice = status === 'denied' ? 'no_access' : status !== 'success' ? null : turn.blocks.length ? 'prepared' : 'nothing_prepared';
    // The note names what was left out and why, for example a product without a known price
    const text = notice && notice !== 'no_access' ? [t(lang, `notices.${notice}`), note].filter(Boolean).join('\n\n') : content;
    emit('delta', { text });
    return { text, notice, status: 'no_ai' };
  }

  const provider = await gateway.getProvider(ctx);

  const limit = ctx.settings.monthlyTokenLimit;
  const overBudget = provider && limit > 0 && (await repo.tokensThisMonth(ctx)) >= limit;
  if (!provider || overBudget) {
    if (intent) await runTool(turn, intent.tool, intent.args);
    return withoutAi(turn, overBudget ? 'over_budget' : 'no_provider');
  }

  // Same question, same person's access, same screen filter, same day → same answer
  const cacheKey = history.length ? null : answerKey(ctx, message);
  const saved = cacheKey && answers.get(cacheKey);
  if (saved) {
    for (const block of saved.blocks) emit('block', block);
    turn.blocks.push(...saved.blocks);
    turn.sources.push(...saved.sources);
    turn.tools.push(...saved.tools.map((x) => ({ ...x, ms: 0 })));
    emit('delta', { text: saved.text });
    return { text: saved.text, status: 'cached' };
  }

  const prefetched = intent?.confident ? await runTool(turn, intent.tool, intent.args) : null;
  const data = prefetched && !prefetched.isError ? { tool: intent.tool, content: prefetched.content } : null;

  // Simple English lookups go to the cheaper model. Reasons, reports, and Tamil or Sinhala
  // writing need the better one.
  const simple = data && lang === 'en' && !report && !/\bwhy\b|should|improve/i.test(message) &&
    !['explain_sales_change', 'get_business_alerts'].includes(intent.tool);
  const model = simple ? provider.models.lite : provider.models.main;

  let text = '';
  let streamed = false;
  const tokens = { ...NO_TOKENS };
  let cost = 0;
  // Services with small limits get no tools for a short question whose figures travel with it.
  // Longer ones often need more than was fetched.
  const tools = provider.slim && data && message.length <= 60 ? [] : toolsFor(ctx);
  let used = model; // a backup model may have answered
  let state = [...recall(history), { role: 'user', content: buildTurn(ctx, { question: message, data, report }) }];

  try {
    for (let round = 0; ; round++) {
      const last = round >= LIMITS.maxToolRounds || turn.tools.length >= LIMITS.maxToolCalls;
      const reply = await provider.generateResponse({
        model,
        system: prompts.load('system'),
        tools,
        state,
        maxTokens: LIMITS.maxOutputTokens[report ? 'Detailed' : ctx.settings.style],
        cacheKey: `peek-ai-${ctx.businessId.slice(0, 8)}`,
        signal: turn.signal,
        onText: (delta) => {
          // Text before and after a tool call are separate paragraphs
          if (text && !streamed) {
            text += '\n\n';
            emit('delta', { text: '\n\n' });
          }
          streamed = true;
          text += delta;
          emit('delta', { text: delta });
        },
      });
      used = reply.model || model;
      for (const k of Object.keys(tokens)) tokens[k] += reply.usage[k] || 0;
      const turnCost = gateway.estimateCost(used, reply.usage, provider.name);
      cost = turnCost === null || cost === null ? null : cost + turnCost;
      const meta = { provider: provider.name, model: used, tokens, cost };

      if (reply.stop === 'refusal') {
        const refused = t(lang, 'notices.refused');
        emit('replace', { text: refused });
        return { ...meta, text: refused, status: 'refused' };
      }
      if (!reply.toolCalls.length) {
        if (reply.stop === 'length') {
          const note = `${text ? '\n\n' : ''}${t(lang, 'notices.cut_off')}`;
          text += note;
          emit('delta', { text: note });
        } else if (cacheKey && text && turn.tools.every((x) => x.status === 'success' && x.name !== 'prepare_action')) {
          answers.set(cacheKey, { text, blocks: turn.blocks, sources: turn.sources, tools: turn.tools }, CACHE.answerMs);
        }
        return { ...meta, text, status: 'success' };
      }

      const results = await Promise.all(
        reply.toolCalls.map(async (call) => {
          if (last) return { id: call.id, isError: true, content: 'No more tool calls for this question. Answer with what you have.' };
          const r = await runTool(turn, call.name, call.args);
          return { id: call.id, isError: r.isError, content: r.content };
        }),
      );
      if (round > LIMITS.maxToolRounds) throw new Error('The model kept asking for tools');
      state = [...reply.state, ...provider.toolResults(results)];
      streamed = false;
    }
  } catch (e) {
    const meta = { provider: provider.name, model: used, tokens, cost };
    if (turn.signal.aborted) return { ...meta, text, status: 'stopped' };
    logger.error(`[ai] ${provider.name} ${model} failed: ${redact(e.message)}`);
    if (!turn.tools.length && intent) await runTool(turn, intent.tool, intent.args);
    const fallback = withoutAi(turn, e.status === 429 ? 'provider_limit' : 'provider_down');
    emit('replace', { text: fallback.text });
    return { ...meta, ...fallback, status: 'failed' };
  }
}

/** Run a tool, show its blocks at once, and keep a short log entry (never the rows). */
async function runTool(turn, name, args) {
  const started = Date.now();
  turn.emit('status', { tool: name });
  let result;
  try {
    result = await executeTool(turn.ctx, name, args);
  } catch (e) {
    logger.error(`[ai] tool ${name} failed: ${e.message}`);
    result = { status: 'failed', isError: true, blocks: [], content: 'These figures could not be loaded.' };
  }
  turn.tools.push({
    name,
    args: result.args || (args && JSON.parse(redact(JSON.stringify(args)))) || {},
    status: result.status,
    ms: Date.now() - started,
    summary: result.isError
      ? { message: result.content.slice(0, 200) }
      : { source: result.source, blocks: result.blocks.map((b) => ({ type: b.type, title: b.title, rows: (b.rows || b.items).length, ...(b.ids && { ids: b.ids }) })) },
  });
  if (!result.isError) {
    turn.sources.push(result.source);
    for (const block of toUi(result.blocks, turn.lang, turn.ctx.currency)) {
      turn.blocks.push(block);
      turn.emit('block', block);
    }
  }
  return result;
}

/** The answer when the model is not available: the figures plus one honest sentence. */
function withoutAi(turn, reason) {
  const denied = turn.tools.length > 0 && turn.tools.every((x) => x.status === 'denied');
  const key = turn.blocks.length ? reason : denied ? 'no_access' : reason === 'no_provider' ? 'not_understood' : reason;
  const text = t(turn.lang, `notices.${key}`);
  return { text, notice: key, status: 'no_ai' };
}

/** Earlier messages, shortened. Tool results are not repeated: only which figures were used. */
function recall(history) {
  const messages = history.map((m) => {
    const calls = (m.metadata?.calls || []).map((c) => `${c.tool} ${JSON.stringify(c.args)}`).join('; ');
    const text = m.content.length > LIMITS.historyChars ? `${m.content.slice(0, LIMITS.historyChars)}…` : m.content;
    return { role: m.role, content: `${calls ? `[figures used: ${calls}]\n` : ''}${text || '(no text)'}` };
  });
  while (messages.length && messages[0].role !== 'user') messages.shift();
  return messages;
}

function lastTool(history) {
  for (let i = history.length - 1; i >= 0; i--) {
    const calls = history[i].metadata?.calls;
    if (calls?.length) return calls[calls.length - 1];
  }
  return null;
}

function answerKey(ctx, message) {
  const question = message.toLowerCase().replace(/[\s?!.]+/g, ' ').trim();
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([ctx.scope, ctx.day, ctx.permissionKey, ctx.role, ctx.settings.language, ctx.settings.style, question]))
    .digest('hex');
}

const NEXT = {
  get_business_overview: ['explain_sales_change', 'compare_branches', 'get_business_alerts'],
  compare_branches: ['explain_sales_change', 'get_profit_loss', 'get_business_alerts'],
  explain_sales_change: ['get_product_sales', 'get_reorder_suggestions', 'get_forecast'],
  get_profit_loss: ['compare_branches', 'get_cash_flow', 'get_business_alerts'],
  get_reorder_suggestions: ['prepare_action', 'get_stock_risks', 'get_purchases', 'get_forecast'],
  get_stock_risks: ['get_reorder_suggestions', 'get_purchases', 'get_business_alerts'],
  get_outstanding_payments: ['get_cash_flow', 'get_customers', 'get_profit_loss'],
  get_cash_flow: ['get_outstanding_payments', 'get_profit_loss', 'get_purchases'],
  get_customers: ['get_outstanding_payments', 'get_product_sales', 'get_forecast'],
  get_purchases: ['get_reorder_suggestions', 'get_outstanding_payments', 'get_stock_risks'],
};
const START = ['get_business_overview', 'get_business_alerts', 'compare_branches', 'get_reorder_suggestions', 'get_profit_loss', 'get_outstanding_payments', 'get_purchases'];

/** Suggested questions the user is allowed to ask. No tokens involved. */
function suggestions(ctx, lang, used = [], count = 3) {
  const allowed = new Set(toolsFor(ctx).map((x) => x.name));
  if (ctx.branches.length < 2) allowed.delete('compare_branches');
  const wanted = [...used.flatMap((u) => NEXT[u] || []), ...START];
  return [...new Set(wanted)]
    .filter((name) => allowed.has(name) && !used.includes(name))
    .slice(0, count)
    .map((name) => t(lang, `questions.${name}`));
}

/** Every question this user can ask, by tool; the screen picks the ones that fit the page. */
function questions(ctx, lang) {
  return toolsFor(ctx)
    .filter((x) => ctx.branches.length > 1 || x.name !== 'compare_branches')
    .map((x) => ({ tool: x.name, text: t(lang, `questions.${x.name}`) }))
    .filter((x) => !x.text.startsWith('questions.'));
}

function answerType(blocks, result) {
  if (['failed', 'refused'].includes(result.status)) return 'error';
  const types = new Set(blocks.map((b) => b.type));
  if (types.has('actions')) return 'actions';
  if (types.has('alerts') && types.size === 1) return 'recommendation';
  return ['chart', 'table', 'metrics'].find((x) => types.has(x)) || 'text';
}

module.exports = { ask, questions, clearAnswerCache: () => answers.clear() };
