'use strict';

/** The owner's choice of AI service: what is offered, saving it, and testing it first. */

const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { CATALOG, serverKey, serverProvider } = require('../config');
const repo = require('../repositories/provider.repository');
const { encrypt, decrypt, canEncrypt } = require('../safety/secrets');
const { redact } = require('../safety/redact');
const gateway = require('./index');

async function describe(ctx) {
  const row = await repo.find(ctx);
  const fallback = serverProvider();
  return {
    selected: row?.provider || 'auto',
    model: row?.model || null,
    key_hint: row?.key_hint || null, // last four characters; the key itself is never sent back
    default_label: fallback ? CATALOG[fallback.name].label : null,
    can_store_keys: canEncrypt(),
    providers: Object.entries(CATALOG).map(([id, p]) => ({
      id, label: p.label, cost: p.cost, about: p.about, privacy: p.privacy, key_url: p.key_url, model: p.main,
      needs_key: id !== 'ollama',
      on_server: Boolean(serverKey(id)),
    })),
  };
}

/** @returns {Promise<{ warning: string|null }>} */
async function choose(ctx, { provider, api_key: newKey, model }) {
  if (provider === 'auto') {
    await repo.clear(ctx);
    return { warning: null };
  }
  if (provider === 'none') {
    await repo.save(ctx, { provider, model: null, secret: null, keyHint: null });
    return { warning: null };
  }

  if (provider === 'ollama' && newKey) throw ApiError.badRequest('Ollama needs no key');
  if (newKey && !canEncrypt()) throw new ApiError(409, 'NO_ENCRYPTION', 'Keys cannot be stored: ENCRYPTION_KEY is not set on the server');
  const owner = gateway.ownerOf(ctx, provider);
  let key = newKey || null;
  let secret = key && encrypt(key, owner);
  let keyHint = key && key.slice(-4);
  if (!key) {
    const row = await repo.find(ctx);
    if (row?.provider === provider && row.secret) {
      try {
        key = decrypt(row.secret, owner);
      } catch {
        throw ApiError.badRequest('The saved key cannot be read any more. Enter it again.');
      }
      ({ secret, key_hint: keyHint } = row);
    }
  }
  // With the installation's key the model stays fixed, so nobody can pick an expensive one at its cost
  const wanted = key || provider === 'ollama' ? model || null : null;
  const conf = gateway.connection(provider, { ownKey: key, model: wanted });
  if (!conf) {
    throw ApiError.badRequest(provider === 'ollama' ? 'Ollama is not set up on this server (OLLAMA_BASE_URL)' : 'Enter a key for this service');
  }

  let warning = null;
  try {
    await gateway.tryConnection(conf);
  } catch (e) {
    logger.warn(`[ai] test of ${provider} failed: ${e.status || ''} ${redact(e.message).slice(0, 200)}`);
    const noCredit = /credits? remaining|insufficient_quota|billing/i.test(`${e.code} ${e.message}`);
    if (e.status !== 429 || noCredit) throw new ApiError(400, 'AI_TEST_FAILED', explain(e, provider));
    warning = 'Saved. The limit of this service is used up for now, so explanations start when it is renewed.';
  }
  await repo.save(ctx, { provider, model: wanted, secret, keyHint });
  return { warning };
}

/** Fixed sentences: the provider's own text could repeat part of the key. */
function explain(e, provider) {
  const { label } = CATALOG[provider];
  // Gemini answers 400 to a wrong key
  if ((provider === 'gemini' && e.status === 400) || e.status === 401 || e.status === 403 || /api.?key/i.test(e.message)) return `${label} did not accept the key.`;
  if (e.status === 404) return provider === 'ollama' ? 'The model is not installed. Run "ollama pull" for it first.' : `${label} does not have this model, or your account may not use it.`;
  if (e.status === 402 || /credits?\b|quota|billing/i.test(e.message)) return `The ${label} account has no credit.`;
  if (/abort|timed? ?out/i.test(`${e.name} ${e.message}`)) return `${label} did not answer in time. It may be busy: try again in a minute. Nothing was saved.`;
  if (!e.status) return `${label} could not be reached.`;
  return `${label} refused the test. Check the key and the model name.`;
}

module.exports = { describe, choose };
