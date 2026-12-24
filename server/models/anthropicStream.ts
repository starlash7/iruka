import type { ModelEvent } from '../core/interfaces.ts';
import { object, tokens, readSseFrames } from './sseFrames.ts';
const metadata = new Set(['ping', 'content_block_stop']);
const hiddenBlocks = new Set(['thinking', 'redacted_thinking']),
  hiddenDeltas = new Set(['thinking_delta', 'signature_delta']);
/** Anthropic Messages SSE: only text deltas and final token totals cross the boundary. Claude 5.5 thinks before it
 * answers, so thinking blocks are expected; they are dropped here and never reach a reader. An answer that ended after
 * the thinking comes out as usage alone, and the caller decides what to do with it. */
export async function* readAnthropicStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  maxCharacters: number,
): AsyncGenerator<ModelEvent> {
  let started = false,
    stopped = false,
    inputTokens = 0,
    outputTokens = 0,
    stopReason: unknown,
    characters = 0;
  for await (const { name, data } of readSseFrames(body, signal)) {
    if (stopped || typeof data.type !== 'string' || (name && name !== data.type))
      throw Error('Invalid provider event');
    if (data.type === 'message_start') {
      if (started) throw Error('Duplicate provider start');
      started = true;
      const usage = object(object(data.message).usage);
      inputTokens =
        tokens(usage.input_tokens) +
        tokens(usage.cache_creation_input_tokens ?? 0) +
        tokens(usage.cache_read_input_tokens ?? 0);
      outputTokens = tokens(usage.output_tokens ?? 0);
    } else if (!started) throw Error('Missing provider start');
    else if (data.type === 'content_block_start') {
      const { type } = object(data.content_block);
      if (type !== 'text' && !hiddenBlocks.has(type as string))
        throw Error('Unsupported provider content');
    } else if (data.type === 'content_block_delta') {
      const delta = object(data.delta);
      if (hiddenDeltas.has(delta.type as string)) continue;
      if (delta.type !== 'text_delta' || typeof delta.text !== 'string')
        throw Error('Unsupported provider delta');
      characters += delta.text.length;
      if (characters > maxCharacters) throw Error('Provider output too long');
      yield { type: 'delta', text: delta.text };
    } else if (data.type === 'message_delta') {
      stopReason = object(data.delta).stop_reason;
      outputTokens = tokens(object(data.usage).output_tokens);
    } else if (data.type === 'message_stop') stopped = true;
    else if (!metadata.has(data.type)) throw Error('Provider failed or returned unsupported event');
  }
  // max_tokens, refusal and pause are incomplete answers and fail closed like OpenAI's incomplete status.
  if (!stopped || (stopReason !== 'end_turn' && stopReason !== 'stop_sequence'))
    throw Error('Incomplete provider response');
  signal.throwIfAborted();
  yield { type: 'usage', inputTokens, outputTokens };
}
