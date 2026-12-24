import type { ModelEvent } from '../core/interfaces.ts';
import { object, tokens, readSseFrames, type RecordValue } from './sseFrames.ts';
function readCompleted(value: unknown, expectedId: string | undefined, text: string) {
  const response = object(value);
  if (
    response.status !== 'completed' ||
    typeof response.id !== 'string' ||
    (expectedId && expectedId !== response.id) ||
    !Array.isArray(response.output)
  )
    throw Error('Incomplete provider response');
  let completedText = '';
  for (const entry of response.output) {
    const item = object(entry);
    if (
      item.type !== 'message' ||
      item.role !== 'assistant' ||
      item.status !== 'completed' ||
      !Array.isArray(item.content)
    )
      throw Error('Unsupported provider output');
    for (const value of item.content) {
      const part = object(value);
      if (part.type !== 'output_text' || typeof part.text !== 'string')
        throw Error('Unsupported provider content');
      completedText += part.text;
    }
  }
  if (!text || completedText !== text) throw Error('Incomplete provider text');
  const usage = object(response.usage),
    inputTokens = tokens(usage.input_tokens),
    outputTokens = tokens(usage.output_tokens);
  if (tokens(usage.total_tokens) !== inputTokens + outputTokens)
    throw Error('Invalid provider totals');
  // input_tokens already includes cached tokens; output_tokens includes reasoning tokens.
  return { type: 'usage' as const, inputTokens, outputTokens };
}
async function* readEvents(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
): AsyncGenerator<RecordValue> {
  for await (const { name, data } of readSseFrames(body, signal)) {
    if (typeof data.type !== 'string' || (name && name !== data.type))
      throw Error('Invalid SSE event');
    yield data;
  }
}
/** Only assistant text and terminal totals cross the internal ModelService boundary. */
export async function* readOpenAIStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  maxCharacters: number,
): AsyncGenerator<ModelEvent> {
  let sequence = -1,
    text = '',
    id: string | undefined,
    usage: Extract<ModelEvent, { type: 'usage' }> | undefined;
  const metadata = new Set([
    'response.created',
    'response.in_progress',
    'response.output_item.added',
    'response.output_item.done',
    'response.content_part.added',
    'response.content_part.done',
    'response.output_text.done',
  ]);
  for await (const event of readEvents(body, signal)) {
    if (
      usage ||
      !Number.isSafeInteger(event.sequence_number) ||
      (event.sequence_number as number) <= sequence
    )
      throw Error('Invalid provider event sequence');
    sequence = event.sequence_number as number;
    if (event.type === 'response.created') {
      const response = object(event.response);
      if (id || typeof response.id !== 'string') throw Error('Invalid provider identity');
      id = response.id;
    } else if (event.type === 'response.output_text.delta') {
      if (typeof event.delta !== 'string') throw Error('Invalid provider delta');
      text += event.delta;
      if (text.length > maxCharacters) throw Error('Provider output too long');
      yield { type: 'delta', text: event.delta };
    } else if (event.type === 'response.completed') usage = readCompleted(event.response, id, text);
    else if (!metadata.has(event.type as string))
      throw Error('Provider refused, failed, or returned unsupported event');
  }
  if (!usage) throw Error('Missing provider completion');
  signal.throwIfAborted();
  yield usage;
}
