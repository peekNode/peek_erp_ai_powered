'use strict';

/**
 * Adapter for services that speak the OpenAI Chat Completions format: Google Gemini, Groq,
 * OpenRouter and Ollama. What differs between them is in ../catalog.json.
 */

const OpenAI = require('openai');

const MAX_WAIT_MS = 12_000;
const SILENT_MS = 25_000; // an overloaded model often says nothing at all

function createCompatibleProvider({ apiKey, baseURL, timeoutMs, spec, backup = null }) {
  // Own retries below: blind ones would use up a small daily limit
  const client = new OpenAI({ apiKey: apiKey || 'none', baseURL, timeout: timeoutMs, maxRetries: 0 });

  async function turn(model, { system, tools, state, maxTokens, signal, onText, onStart }) {
    const extra = !spec.extra_only_for || model.startsWith(spec.extra_only_for) ? spec.extra : {};
    const stream = await client.chat.completions.create(
      {
        model,
        messages: [{ role: 'system', content: system }, ...state],
        ...(tools.length && {
          tools: tools.map((t) => ({
            type: 'function',
            function: { name: t.name, description: t.description, parameters: plain(t.parameters) },
          })),
        }),
        max_tokens: Math.min(Math.max(maxTokens, spec.min_output || 0), spec.max_output || Infinity),
        stream: true,
        stream_options: { include_usage: true },
        ...extra,
      },
      { signal },
    );

    let text = '';
    let finish = null;
    let usage = null;
    const calls = [];
    const visible = hideThinking((piece) => {
      text += piece;
      onText(piece);
    });
    for await (const chunk of stream) {
      onStart?.();
      if (chunk.error) throw Object.assign(new Error(chunk.error.message || 'The AI provider failed'), { status: chunk.error.code });
      if (chunk.usage) usage = chunk.usage;
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      if (choice.delta?.content) visible.push(choice.delta.content);
      for (const part of choice.delta?.tool_calls || []) addCall(calls, part);
      if (choice.finish_reason) finish = choice.finish_reason;
    }
    visible.end();
    if (!finish) throw new Error('The AI provider closed the connection early');
    if (finish === 'error') throw new Error('The AI provider failed');

    const toolCalls = calls.filter(Boolean).map(({ index: _i, ...c }, i) => ({ ...c, id: c.id || `call_${Date.now()}_${i}` }));
    if (finish === 'stop' && !text.trim() && !toolCalls.length) throw new Error('The AI model gave an empty answer');
    const cutOff = finish === 'length';
    const cached = usage?.prompt_tokens_details?.cached_tokens || 0;
    return {
      model,
      // Calls go back exactly as received: Gemini signs them in an extra field
      state: [...state, { role: 'assistant', content: text || (toolCalls.length ? null : ''), ...(toolCalls.length && { tool_calls: toolCalls }) }],
      // Calls of a cut-off turn may have truncated arguments: never run them
      toolCalls: cutOff ? [] : toolCalls.map((c) => ({ id: c.id, name: c.function.name, args: parseArgs(c.function.arguments) })),
      stop: finish === 'content_filter' ? 'refusal' : cutOff ? 'length' : 'end',
      usage: {
        // Not every model reports usage. An estimate keeps the monthly limit working.
        input: usage ? Math.max(0, (usage.prompt_tokens || 0) - cached) : Math.ceil(JSON.stringify([system, state]).length / 4),
        cached,
        cacheWrite: 0,
        output: usage ? usage.completion_tokens || 0 : Math.ceil(text.length / 4),
      },
    };
  }

  return {
    /** One model turn. A reached limit is tried once more: on the backup model, or after a short wait. */
    async generateResponse(request) {
      let shown = false;
      const onText = (delta) => {
        shown = true;
        request.onText(delta);
      };
      const canSwitch = backup && backup !== request.model;
      const silent = new AbortController();
      const timer = canSwitch && setTimeout(() => silent.abort(), request.silentMs || SILENT_MS);
      const signal = request.signal ? AbortSignal.any([request.signal, silent.signal]) : silent.signal;
      try {
        return await turn(request.model, { ...request, signal, onText, onStart: () => clearTimeout(timer) });
      } catch (e) {
        if (shown || request.signal?.aborted) throw e;
        if (silent.signal.aborted) return turn(backup, request);
        const busy = e.status === 429 || e.status >= 500;
        if (busy && canSwitch) return turn(backup, request);
        const wait = e.status >= 500 ? 1000 : Number(e.headers?.get?.('retry-after')) * 1000;
        if (!busy || !(wait > 0 && wait <= MAX_WAIT_MS)) throw e;
        await new Promise((resolve) => setTimeout(resolve, wait));
        if (request.signal?.aborted) throw e;
        return turn(request.model, request);
      } finally {
        clearTimeout(timer);
      }
    },

    /** Is the model there? Does not load it, which can take minutes on a local computer. */
    findModel: (model, signal) => client.models.retrieve(model, { signal }),

    toolResults: (results) => results.map((r) => ({ role: 'tool', tool_call_id: r.id, content: r.content })),
  };
}

/** Not every service knows `additionalProperties`. Arguments are checked by our own code anyway. */
function plain(schema) {
  if (Array.isArray(schema)) return schema.map(plain);
  if (!schema || typeof schema !== 'object') return schema;
  return Object.fromEntries(Object.entries(schema).filter(([k]) => k !== 'additionalProperties').map(([k, v]) => [k, plain(v)]));
}

/** Some open models write their reasoning into the answer, as <think>…</think> at the start. */
function hideThinking(show) {
  let held = '';
  let done = false;
  const release = () => {
    done = true;
    if (held) show(held);
  };
  return {
    push(piece) {
      if (done) return show(piece);
      held += piece;
      const start = held.trimStart();
      if (start.startsWith('<think>')) {
        const end = start.indexOf('</think>');
        if (end < 0) return undefined;
        held = start.slice(end + 8).trimStart();
        return held ? release() : undefined;
      }
      return '<think>'.startsWith(start) ? undefined : release();
    },
    end() {
      if (!done && !held.trimStart().startsWith('<think>')) release();
    },
  };
}

/** Put a streamed piece where it belongs. Some services send whole calls that share index 0 or have none. */
function addCall(calls, part) {
  let at = part.index ?? (part.id ? calls.length : Math.max(0, calls.length - 1));
  if (part.id && calls[at]?.id && calls[at].id !== part.id) at = calls.length;
  const { function: fn = {}, ...rest } = part;
  const call = calls[at] || (calls[at] = { type: 'function', function: { name: '', arguments: '' } });
  for (const [key, value] of Object.entries(rest)) if (value !== undefined && value !== null && value !== '') call[key] = value;
  if (fn.name) call.function.name = fn.name;
  if (fn.arguments) call.function.arguments += fn.arguments;
}

function parseArgs(text) {
  try {
    return JSON.parse(text || '{}');
  } catch {
    return null; // reported to the model as invalid arguments
  }
}

module.exports = createCompatibleProvider;
