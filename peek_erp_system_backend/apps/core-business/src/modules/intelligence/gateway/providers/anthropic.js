'use strict';

/** Claude adapter (Messages API). */

const sdk = require('@anthropic-ai/sdk');

const Anthropic = sdk.default || sdk;

function createAnthropicProvider({ apiKey, timeoutMs }) {
  const client = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries: 2 });

  return {
    async generateResponse({ model, system, tools, state, maxTokens, signal, onText }) {
      const params = {
        model,
        max_tokens: maxTokens,
        // Tools and system prompt are the same for every question: cache them together.
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.parameters,
        })),
        messages: state,
        output_config: { effort: 'low' },
      };
      // A request declined by a safety classifier is retried on another Claude model by the
      // API itself. Haiku does not support this.
      const stream = model.includes('haiku')
        ? client.messages.stream(params, { signal })
        : client.beta.messages.stream(
            { ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' },
            { signal },
          );
      stream.on('text', (delta) => onText(delta));
      const message = await stream.finalMessage();

      const usage = message.usage || {};
      return {
        state: [...state, { role: 'assistant', content: message.content }],
        toolCalls:
          message.stop_reason === 'tool_use'
            ? message.content
                .filter((b) => b.type === 'tool_use')
                .map((b) => ({ id: b.id, name: b.name, args: b.input }))
            : [],
        stop:
          message.stop_reason === 'refusal'
            ? 'refusal'
            : message.stop_reason === 'max_tokens'
              ? 'length'
              : 'end',
        usage: {
          input: usage.input_tokens || 0,
          cached: usage.cache_read_input_tokens || 0,
          cacheWrite: usage.cache_creation_input_tokens || 0,
          output: usage.output_tokens || 0,
        },
      };
    },

    toolResults: (results) => [
      {
        role: 'user',
        content: results.map((r) => ({
          type: 'tool_result',
          tool_use_id: r.id,
          content: r.content,
          ...(r.isError ? { is_error: true } : {}),
        })),
      },
    ],
  };
}

module.exports = createAnthropicProvider;
