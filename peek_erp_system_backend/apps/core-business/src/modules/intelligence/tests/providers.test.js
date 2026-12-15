'use strict';

const http = require('http');

jest.mock('../repositories/provider.repository', () => ({ find: jest.fn(async () => null), save: jest.fn(), clear: jest.fn() }));
const repo = require('../repositories/provider.repository');
const createProvider = require('../gateway/providers/compatible');
const gateway = require('../gateway');
const { CATALOG } = require('../config');
const { describe: describeSettings, choose } = require('../gateway/settings.service');
const { encrypt, decrypt } = require('../safety/secrets');

const ctx = { businessId: 'biz', userId: 'u1' };
const USAGE = { choices: [], usage: { prompt_tokens: 100, completion_tokens: 7, prompt_tokens_details: { cached_tokens: 40 } } };
const delta = (d, finish = null) => ({ choices: [{ index: 0, delta: d, finish_reason: finish }] });

let server;
let baseURL;
let replies; // per request: chunks, or { status, headers }
let seen;

beforeAll((done) => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      seen.push({ url: req.url, auth: req.headers.authorization, body: body && JSON.parse(body) });
      const reply = replies.shift();
      if (reply === 'silent') return;
      if (!Array.isArray(reply)) {
        res.writeHead(reply.status, { 'content-type': 'application/json', ...reply.headers });
        res.end(JSON.stringify(reply.json || { error: { message: 'bad key sk-secret' } }));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const c of reply) res.write(`data: ${JSON.stringify(c)}\n\n`);
      res.end('data: [DONE]\n\n');
    });
  }).listen(0, '127.0.0.1', () => {
    baseURL = `http://127.0.0.1:${server.address().port}/v1`;
    done();
  });
});
afterAll((done) => {
  server.closeAllConnections();
  server.close(done);
});

const ENV = ['AI_PROVIDER', 'AI_MODEL', 'AI_MODEL_LITE', 'ENCRYPTION_KEY', 'OLLAMA_BASE_URL', ...Object.values(CATALOG).map((p) => p.env)];
const before = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
beforeEach(() => {
  jest.clearAllMocks();
  repo.find.mockResolvedValue(null);
  for (const k of ENV) delete process.env[k];
  process.env.ENCRYPTION_KEY = 'a'.repeat(64);
  seen = [];
  replies = [];
});
afterAll(() => {
  for (const k of ENV) if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k];
});

const call = async (options = {}, over = {}) => {
  const shown = [];
  const p = createProvider({ apiKey: 'k', baseURL, timeoutMs: 5000, spec: CATALOG.gemini, ...options });
  const result = await p.generateResponse({
    model: 'm', system: 'S', tools: [{ name: 't', description: 'd', parameters: { type: 'object' } }],
    state: [{ role: 'user', content: 'Q' }], maxTokens: 3000, onText: (x) => shown.push(x), ...over,
  });
  return { p, result, shown: shown.join('') };
};

describe('services with the OpenAI format', () => {
  test('an answer: request format, text and tokens', async () => {
    replies = [[delta({ content: 'Hel' }), delta({ content: 'lo' }, 'stop'), USAGE]];
    const { result, shown } = await call();
    expect(shown).toBe('Hello');
    expect(result).toMatchObject({ stop: 'end', toolCalls: [], usage: { input: 60, cached: 40, output: 7 } });
    expect(seen[0]).toMatchObject({
      url: '/v1/chat/completions', auth: 'Bearer k',
      body: { max_tokens: 3000, reasoning_effort: 'low', messages: [{ role: 'system', content: 'S' }, { role: 'user', content: 'Q' }] },
    });
  });

  test('streamed tool calls are joined, and signatures go back unchanged', async () => {
    const extra = { google: { thought_signature: 'sig' } };
    replies = [[
      delta({ tool_calls: [{ index: 0, id: 'a', type: 'function', function: { name: 't', arguments: '{"x"' }, extra_content: extra }] }),
      delta({ tool_calls: [{ index: 0, function: { arguments: ':1}' } }] }),
      delta({ tool_calls: [{ index: 0, id: 'b', type: 'function', function: { name: 't', arguments: '{bad' } }] }, 'tool_calls'),
    ]];
    const { p, result } = await call();
    expect(result.toolCalls).toEqual([{ id: 'a', name: 't', args: { x: 1 } }, { id: 'b', name: 't', args: null }]);
    expect(result.state.at(-1).tool_calls[0]).toEqual({ id: 'a', type: 'function', function: { name: 't', arguments: '{"x":1}' }, extra_content: extra });
    expect(p.toolResults([{ id: 'a', content: 'r' }])).toEqual([{ role: 'tool', tool_call_id: 'a', content: 'r' }]);
  });

  test('calls of a cut-off answer are not run', async () => {
    replies = [[delta({ tool_calls: [{ index: 0, id: 'a', function: { name: 't', arguments: '{}' } }] }, 'length')]];
    expect((await call()).result).toMatchObject({ stop: 'length', toolCalls: [] });
  });

  test('reasoning written into the answer is hidden', async () => {
    replies = [[delta({ content: '<thi' }), delta({ content: 'nk>secret</th' }), delta({ content: 'ink>\n\nGood <b' }, 'stop')]];
    expect((await call()).shown).toBe('Good <b');
  });

  test('empty and broken-off answers are errors', async () => {
    replies = [[delta({}, 'stop')], [delta({ content: 'Hal' })]];
    await expect(call()).rejects.toThrow('empty');
    await expect(call()).rejects.toThrow('early');
  });

  test('a reached limit: the backup model once, otherwise a short wait, never a long one', async () => {
    const ok = [delta({ content: 'ok' }, 'stop')];
    replies = [{ status: 429 }, ok];
    expect((await call({ backup: 'm2' })).result.model).toBe('m2');
    replies = [{ status: 429, headers: { 'retry-after': '1' } }, ok];
    expect((await call()).result.model).toBe('m');
    replies = [{ status: 429, headers: { 'retry-after': '600' } }];
    await expect(call()).rejects.toMatchObject({ status: 429 });
  });

  test('a model that stays silent is replaced by the backup model', async () => {
    replies = ['silent', [delta({ content: 'ok' }, 'stop')]];
    expect((await call({ backup: 'm2' }, { silentMs: 200 })).result.model).toBe('m2');
  });

  test('settings only some Groq models accept are left out for others', async () => {
    const ok = () => [delta({ content: 'ok' }, 'stop')];
    replies = [ok(), ok()];
    await call({ spec: CATALOG.groq }, { model: 'openai/gpt-oss-20b' });
    await call({ spec: CATALOG.groq }, { model: 'qwen/qwen3.8-27b' });
    expect(seen[0].body).toMatchObject({ reasoning_effort: 'low', max_tokens: 2000 });
    expect(seen[1].body.reasoning_effort).toBeUndefined();
  });
});

describe('choosing a service', () => {
  test('keys are encrypted for one business and provider', () => {
    const stored = encrypt('my-key-1234', 'biz:groq');
    expect(stored).not.toContain('my-key');
    expect(decrypt(stored, 'biz:groq')).toBe('my-key-1234');
    expect(() => decrypt(stored, 'other:groq')).toThrow();
  });

  test('default from .env, own choice first, and never another company instead', async () => {
    expect(await gateway.getProvider(ctx)).toBeNull();
    process.env.GEMINI_API_KEY = 'g';
    expect(await gateway.getProvider(ctx)).toMatchObject({ name: 'gemini', models: { main: CATALOG.gemini.main } });
    repo.find.mockResolvedValue({ provider: 'groq', secret: encrypt('own-key-1', 'biz:groq'), model: 'x' });
    expect(await gateway.getProvider(ctx)).toMatchObject({ name: 'groq', models: { main: 'x', lite: 'x' } });
    repo.find.mockResolvedValue({ provider: 'groq', secret: null });
    expect(await gateway.getProvider(ctx)).toBeNull();
    repo.find.mockResolvedValue({ provider: 'none' });
    expect(await gateway.getProvider(ctx)).toBeNull();
    repo.find.mockResolvedValue({ provider: 'groq', secret: encrypt('own-key-1', 'other:groq') });
    expect(await gateway.getProvider(ctx)).toBeNull();
  });

  test('the key is never sent back', async () => {
    repo.find.mockResolvedValue({ provider: 'groq', secret: encrypt('own-key-1234', 'biz:groq'), key_hint: '1234', model: null });
    const out = JSON.stringify(await describeSettings(ctx));
    expect(out).toContain('"key_hint":"1234"');
    expect(out).not.toMatch(/own-key|secret/);
  });

  test('a service is tested before it is saved, with plain messages', async () => {
    process.env.OLLAMA_BASE_URL = baseURL;
    replies = [{ status: 404 }];
    await expect(choose(ctx, { provider: 'ollama', model: 'nope' })).rejects.toThrow('not installed');
    expect(repo.save).not.toHaveBeenCalled();
    replies = [{ status: 200, json: { id: 'gemma4' } }];
    await choose(ctx, { provider: 'ollama' });
    expect(repo.save).toHaveBeenCalledWith(ctx, { provider: 'ollama', model: null, secret: null, keyHint: null });
    await expect(choose(ctx, { provider: 'groq' })).rejects.toThrow('Enter a key');
  });
});
