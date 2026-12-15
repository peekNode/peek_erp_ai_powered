'use strict';

/**
 * Explain a screen in plain words. One model call without tools, because the figures are
 * loaded here first. The text is stored and shared by everyone with the same view for the
 * rest of the day, so opening a screen again costs nothing.
 */

const crypto = require('crypto');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { LIMITS } = require('../config');
const gateway = require('../gateway');
const prompts = require('../prompts');
const repo = require('../repositories/ai.repository');
const { allowRequest } = require('../safety/limits');
const { redact } = require('../safety/redact');
const { mayUse } = require('../tools');
const { addDays } = require('../tools/periods');
const { interfaceLanguage } = require('../assistant/context');
const { t } = require('../locales');
const { SCREENS, SNAPSHOT } = require('./screens');
const { compact } = require('./compact');
const GUIDE = require('./guide.json');

/** What each chart shows and how to read it. Written by hand: always right, and free. */
const guide = (lang) => Object.fromEntries(Object.entries(GUIDE).map(([id, text]) => [id, text[lang] || text.en]));

function rangeOf({ from, to, group_by: unit = 'day' }) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return { from, to, unit, prevFrom: addDays(from, -days), prevTo: addDays(from, -1) };
}

/**
 * @param {object} ctx  from assistant/context.js, with the branch on the screen selected
 * @param {{ screen, section, from, to, group_by, cached_only, refresh }} wanted  validated
 * @param {(event: string, data: object) => void} emit
 */
async function explain(ctx, wanted, emit, signal) {
  const screen = SCREENS[wanted.screen];
  if (!mayUse({ permissions: screen.needs }, ctx.permissions)) throw ApiError.forbidden('You are not permitted to see these figures');
  if (wanted.section && !screen.sections[wanted.section]) throw ApiError.badRequest('Unknown part of the screen');
  const lang = interfaceLanguage(ctx.settings);
  const snapshot = SNAPSHOT.has(wanted.screen);
  const range = rangeOf(wanted);
  const key = crypto.createHash('sha256').update(JSON.stringify([
    wanted.screen, wanted.section || null, snapshot ? null : [range.from, range.to, range.unit],
    ctx.scope.branchIds ? [...ctx.scope.branchIds].sort() : null, ctx.day, lang, ctx.currency,
  ])).digest('hex');

  if (!wanted.refresh) {
    const saved = await repo.findExplanation(ctx, key);
    if (saved) return emit('done', { text: saved.text, written_at: saved.created_at, from_cache: true, notice: null });
  }
  const stop = (notice) => emit('done', { text: '', written_at: null, from_cache: false, notice: notice && t(lang, `explain.${notice}`) });
  if (wanted.cached_only) return stop(null);

  if (!allowRequest(ctx)) throw new ApiError(429, 'AI_RATE_LIMIT', 'Too many questions in a short time. Please wait a minute.');
  const provider = await gateway.getProvider(ctx);
  if (!provider) return stop('no_provider');
  const limit = ctx.settings.monthlyTokenLimit;
  if (limit > 0 && (await repo.tokensThisMonth(ctx)) >= limit) return stop('over_budget');

  emit('start', {});
  const started = Date.now();
  const all = await screen.load(ctx, range);
  const data = wanted.section
    ? Object.fromEntries(screen.sections[wanted.section].filter((k) => all[k] !== undefined).map((k) => [k, all[k]]))
    : all;
  const about = wanted.section ? GUIDE[`${wanted.screen}.${wanted.section}`]?.en : '';
  const usage = { provider: provider.name, model: provider.models.main, status: 'success', tokens: { input: 0, cached: 0, cacheWrite: 0, output: 0 }, cost: null };
  let text = '';
  let notice = null;
  try {
    const reply = await provider.generateResponse({
      model: provider.models.main,
      system: prompts.load('explain'),
      tools: [],
      state: [{
        role: 'user',
        content: prompts.render('explain.turn', {
          today: ctx.day, currency: ctx.currency,
          period: snapshot ? 'the situation today' : `${range.from} to ${range.to}${range.to >= ctx.day ? ' (today unfinished)' : ''}`,
          branch: ctx.selectedBranch?.name || (ctx.accessibleBranchIds ? ctx.branches.map((b) => b.name).join(', ') : 'all branches'),
          screen: `${wanted.screen}${wanted.section ? `, part: ${wanted.section.replace(/_/g, ' ')}` : ''}`,
          about: about ? `what it shows: ${about}` : '',
          data: redact(compact(data, { today: ctx.day, from: range.from })),
          labels: ['happened', 'matters', 'do'].map((k) => `**${t(lang, `explain.${k}`)}**`).join(', '),
          language: prompts.load(`language.${lang}`),
        }),
      }],
      maxTokens: LIMITS.maxOutputTokens.Short,
      cacheKey: `peek-explain-${ctx.businessId.slice(0, 8)}`,
      signal,
      onText: (delta) => {
        text += delta;
        emit('delta', { text: delta });
      },
    });
    Object.assign(usage, {
      model: reply.model || usage.model, tokens: reply.usage,
      cost: gateway.estimateCost(reply.model || usage.model, reply.usage, provider.name),
    });
    if (reply.stop !== 'end' || !text.trim()) {
      usage.status = reply.stop === 'refusal' ? 'refused' : 'failed';
      notice = 'failed';
    }
  } catch (e) {
    usage.status = signal.aborted ? 'stopped' : 'failed';
    notice = e.status === 429 ? 'limit' : 'failed';
    if (!signal.aborted) logger.error(`[ai] explain with ${provider.name} failed: ${redact(e.message)}`);
  }
  await repo.saveUsage(ctx, { ...usage, feature: 'explain', ms: Date.now() - started });
  if (signal.aborted) return undefined;
  if (notice) return stop(notice);
  text = paragraphs(text);
  const saved = await repo.saveExplanation(ctx, key, text);
  return emit('done', { text, written_at: saved.created_at, from_cache: false, notice: null });
}

/** Some models run the three parts together: each label starts a new paragraph. */
const paragraphs = (text) => text.trim().replace(/\s*(\*\*[^*\n]{3,40}\*\*)/g, (all, label, at) => `${at ? '\n\n' : ''}${label}`);

module.exports = { explain, guide, SCREENS };
