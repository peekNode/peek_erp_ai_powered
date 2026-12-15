'use strict';

/**
 * AI gateway: the only place that talks to an AI provider.
 *
 * Adapters share one contract, so the rest of the module never sees provider formats:
 *   generateResponse({ model, system, tools, state, maxTokens, cacheKey, signal, onText })
 *     → { state, toolCalls: [{ id, name, args }], stop: 'end'|'length'|'refusal', usage, model? }
 *   toolResults([{ id, content, isError }]) → messages to append to `state`
 *
 * Which provider: the choice of the business (its own key, or the key of this installation),
 * otherwise the default from .env. A provider that fails is never replaced by another company.
 */

const crypto = require('crypto');
const logger = require('../../../globals/logger');
const { LIMITS, CATALOG, serverKey, serverProvider } = require('../config');
const settings = require('../repositories/provider.repository');
const { decrypt } = require('../safety/secrets');
const PRICES = require('./pricing.json');

let override = null; // tests
const adapters = new Map();
const TEST_MS = 25_000; // the web server in front gives up after 30 seconds

const ownerOf = (ctx, provider) => `${ctx.businessId}:${provider}`;

/** { name, models, slim, generateResponse, toolResults } */
function build({ name, apiKey, models, backup = null }) {
  const spec = CATALOG[name];
  const timeoutMs = spec.timeout_ms || LIMITS.providerTimeoutMs;
  const id = crypto.createHash('sha256').update(JSON.stringify([name, apiKey, backup])).digest('hex');
  let adapter = adapters.get(id);
  if (!adapter) {
    if (adapters.size > 200) adapters.clear();
    if (name === 'openai') adapter = require('./providers/openai')({ apiKey, timeoutMs });
    else if (name === 'anthropic') adapter = require('./providers/anthropic')({ apiKey, timeoutMs });
    else {
      // The address of Ollama comes from the server only: a business must not be able to point
      // this service at other machines in its network.
      const local = name === 'ollama';
      adapter = require('./providers/compatible')({
        spec, backup, timeoutMs,
        apiKey: local ? null : apiKey,
        baseURL: local ? apiKey : spec.baseURL,
      });
    }
    adapters.set(id, adapter);
  }
  return { name, label: spec.label, models, slim: Boolean(spec.slim), ...adapter };
}

/** Connection for a provider and optional own key and model; null when there is no key. */
function connection(name, { ownKey = null, model = null } = {}) {
  const spec = CATALOG[name];
  const apiKey = ownKey || serverKey(name);
  if (!spec || !apiKey) return null;
  return {
    name,
    apiKey,
    models: model ? { main: model, lite: model } : { main: spec.main, lite: spec.lite },
    backup: model ? null : spec.backup,
  };
}

/** The provider for this business, or null: then the assistant shows figures only. */
async function getProvider(ctx) {
  if (override) return override;
  const row = await settings.find(ctx);
  if (!row) {
    const conf = serverProvider();
    return conf && build(conf);
  }
  if (row.provider === 'none' || !CATALOG[row.provider]) return null;
  let ownKey = null;
  if (row.secret) {
    try {
      ownKey = decrypt(row.secret, ownerOf(ctx, row.provider));
    } catch {
      logger.error('[ai] a stored key cannot be read; was ENCRYPTION_KEY changed? The key must be entered again');
      return null;
    }
  }
  const conf = connection(row.provider, { ownKey, model: row.model });
  return conf && build(conf);
}

/** Ask for one word to find out whether key and model work. Throws the provider's error. */
async function tryConnection(conf) {
  const provider = build(conf);
  const signal = AbortSignal.timeout(TEST_MS);
  if (conf.name === 'ollama') {
    await provider.findModel(conf.models.main, signal);
    return;
  }
  await provider.generateResponse({
    model: conf.models.main, system: 'Reply with OK.', tools: [], state: [{ role: 'user', content: 'OK?' }],
    maxTokens: 1000, cacheKey: 'peek-ai-test', signal, silentMs: 8000, onText: () => {},
  });
}

/** Estimated USD for one turn; null when the model's price is unknown. Cache writes cost 1.25x. */
function estimateCost(model, usage, providerName) {
  if (providerName === 'ollama' || model.endsWith(':free') || model === 'openrouter/free') return 0;
  const price = PRICES[model];
  if (!Array.isArray(price)) return null;
  const [input, cached, output] = price;
  return (
    (usage.input * input +
      usage.cached * cached +
      usage.cacheWrite * input * 1.25 +
      usage.output * output) /
    1e6
  );
}

module.exports = {
  getProvider,
  connection,
  tryConnection,
  ownerOf,
  estimateCost,
  setProviderForTests: (p) => {
    override = p;
  },
};
