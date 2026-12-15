'use strict';

/** OpenAI adapter (Responses API). Nothing is stored at the provider: store = false. */

const OpenAI = require('openai');

function createOpenAIProvider({ apiKey, timeoutMs }) {
  const client = new OpenAI({ apiKey, timeout: timeoutMs, maxRetries: 2 });

  return {
    /** One model turn. `state` is this adapter's own message list, passed back unchanged. */
    async generateResponse({ model, system, tools, state, maxTokens, cacheKey, signal, onText }) {
      const stream = await client.responses.create(
        {
          model,
          instructions: system,
          input: state,
          tools: tools.map((t) => ({
            type: 'function',
            name: t.name,
            description: t.description,
            parameters: t.parameters,
            strict: false, // arguments are validated by the tool executor
          })),
          max_output_tokens: maxTokens,
          reasoning: { effort: 'low' },
          include: ['reasoning.encrypted_content'],
          prompt_cache_key: cacheKey,
          store: false,
          stream: true,
        },
        { signal },
      );

      let final = null;
      for await (const event of stream) {
        if (event.type === 'response.output_text.delta') onText(event.delta);
        else if (event.type === 'response.completed' || event.type === 'response.incomplete') {
          final = event.response;
        } else if (event.type === 'response.failed') {
          throw new Error(event.response?.error?.message || 'The AI provider failed');
        } else if (event.type === 'error') {
          throw new Error(event.message || 'The AI provider failed');
        }
      }
      if (!final) throw new Error('The AI provider closed the connection early');

      const calls = final.output.filter((i) => i.type === 'function_call');
      const refused = final.output.some((i) =>
        (i.content || []).some((c) => c.type === 'refusal'),
      );
      const cached = final.usage?.input_tokens_details?.cached_tokens || 0;
      return {
        state: [...state, ...final.output],
        // Calls of a cut-off turn may have truncated arguments: never run them.
        toolCalls:
          final.status === 'completed'
            ? calls.map((c) => ({ id: c.call_id, name: c.name, args: parseArgs(c.arguments) }))
            : [],
        stop: refused ? 'refusal' : final.status === 'completed' ? 'end' : 'length',
        usage: {
          input: (final.usage?.input_tokens || 0) - cached,
          cached,
          cacheWrite: 0,
          output: final.usage?.output_tokens || 0,
        },
      };
    },

    toolResults: (results) =>
      results.map((r) => ({ type: 'function_call_output', call_id: r.id, output: r.content })),
  };
}

function parseArgs(text) {
  try {
    return JSON.parse(text || '{}');
  } catch {
    return null; // reported to the model as invalid arguments
  }
}

module.exports = createOpenAIProvider;
