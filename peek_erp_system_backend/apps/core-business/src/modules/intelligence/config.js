'use strict';

/** Peek Intelligence settings that come from the environment (see .env.example). */

const env = (key, fallback = '') => (process.env[key] || '').trim() || fallback;

const CATALOG = Object.fromEntries(
  Object.entries(require('./gateway/catalog.json')).filter(([name]) => !name.startsWith('_')),
);
// Without AI_PROVIDER the first one with a key is used
const ORDER = ['openai', 'anthropic', 'gemini', 'groq', 'openrouter', 'ollama'];

/** The key of this installation for a provider (for Ollama: its address), or ''. */
const serverKey = (name) => (CATALOG[name] ? env(CATALOG[name].env) : '');

/** The default provider from .env, or null when no key is set. Read per call so tests can change it. */
function serverProvider() {
  const wanted = env('AI_PROVIDER').toLowerCase();
  const name = (wanted ? [wanted] : ORDER).find((p) => serverKey(p));
  if (!name) return null;
  const spec = CATALOG[name];
  const model = env('AI_MODEL');
  return {
    name,
    apiKey: serverKey(name),
    models: { main: model || spec.main, lite: env('AI_MODEL_LITE', model || spec.lite) },
    backup: model ? null : spec.backup,
  };
}

module.exports = {
  CATALOG,
  serverKey,
  serverProvider,
  LIMITS: {
    maxQuestionChars: 2000,
    maxToolRounds: 4, // model ↔ tool round trips per question
    maxToolCalls: 6,
    historyMessages: 6, // earlier messages sent to the model
    historyChars: 500, // each earlier message is cut to this length
    llmRows: 12, // rows of a table sent to the model (the screen gets all of them)
    uiRows: 100,
    maxOutputTokens: { Short: 3000, Detailed: 6000 }, // includes the model's own reasoning
    requestsPerMinutePerUser: 12,
    requestsPerMinutePerBusiness: 60,
    providerTimeoutMs: 90_000,
    toolTimeoutMs: 30_000,
  },
  ACTIONS: {
    expiryHours: 72, // stock and prices move on: an old draft must be prepared again
    maxDrafts: 40, // per request
    maxLines: 60, // per draft
    maxPendingPerUser: 80,
  },
  CACHE: { answerMs: 10 * 60_000, toolMs: 3 * 60_000, signalsMs: 10 * 60_000, directoryMs: 5 * 60_000 },
  RETENTION_DAYS: parseInt(env('AI_RETENTION_DAYS', '180'), 10) || 180,
};
