import { createModelRuntime } from '../../server/models/index.ts';
import { dollars } from './measure.mjs';

/** A real model behind the same adapter the server uses. `used` collects tokens per model, whoever asks. */
export function connect({ key, modelId, send, used, maxOutputTokens = 6000 }) {
  // A model without a known price stops here, before anything is paid for.
  dollars(modelId, { input: 0, output: 0 });
  const { model } = createModelRuntime({
    provider: 'anthropic',
    apiKey: key,
    modelId,
    timeoutMs: 55000,
    maxOutputTokens,
    policy: {
      maxContextTokens: 32000,
      maxOutputCharacters: 8000,
      reservedCredits: 3,
      actualCredits: () => 2,
    },
    safety: { id: 'eval-live', check: async () => true },
    fetch: async (...args) => send(...args),
  });
  return {
    async *stream(input) {
      for await (const event of model.stream(input)) {
        if (event.type === 'usage') {
          const sum = (used[modelId] ??= { calls: 0, input: 0, output: 0 });
          sum.calls++;
          sum.input += event.inputTokens;
          sum.output += event.outputTokens;
        }
        yield event;
      }
    },
  };
}
/** One question to a model, answered as a whole. */
export async function askOnce(model, messages, milliseconds = 60000) {
  let text = '';
  for await (const event of model.stream({ messages, signal: AbortSignal.timeout(milliseconds) }))
    if (event.type === 'delta') text += event.text;
  return text;
}
