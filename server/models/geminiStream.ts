import type { ModelEvent } from '../core/interfaces.ts';
import { object, tokens, readSseFrames } from './sseFrames.ts';
/** Gemini streamGenerateContent (alt=sse): text parts and final usage only. Thought parts are never forwarded. */
export async function* readGeminiStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  maxCharacters: number,
): AsyncGenerator<ModelEvent> {
  let text = '',
    finish: unknown,
    usage: { inputTokens: number; outputTokens: number } | undefined;
  for await (const { data } of readSseFrames(body, signal)) {
    if (finish !== undefined) throw Error('Provider event after finish');
    if (data.promptFeedback && object(data.promptFeedback).blockReason)
      throw Error('Provider blocked prompt');
    const candidates = data.candidates;
    if (!Array.isArray(candidates) || candidates.length !== 1)
      throw Error('Unsupported provider candidates');
    const candidate = object(candidates[0]);
    const parts = candidate.content === undefined ? [] : (object(candidate.content).parts ?? []);
    if (!Array.isArray(parts)) throw Error('Unsupported provider content');
    for (const value of parts) {
      const part = object(value);
      if (part.thought === true) continue;
      if (typeof part.text !== 'string') throw Error('Unsupported provider part');
      text += part.text;
      if (text.length > maxCharacters) throw Error('Provider output too long');
      if (part.text) yield { type: 'delta', text: part.text };
    }
    if (data.usageMetadata !== undefined) {
      const meta = object(data.usageMetadata);
      usage = {
        inputTokens: tokens(meta.promptTokenCount),
        outputTokens: tokens(meta.candidatesTokenCount ?? 0) + tokens(meta.thoughtsTokenCount ?? 0),
      };
    }
    if (candidate.finishReason !== undefined) finish = candidate.finishReason;
  }
  // MAX_TOKENS, SAFETY, RECITATION and other reasons are incomplete answers and fail closed.
  if (finish !== 'STOP' || !text || !usage) throw Error('Incomplete provider response');
  signal.throwIfAborted();
  yield { type: 'usage', ...usage };
}
