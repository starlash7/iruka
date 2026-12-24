import { awaitWithSignal } from './requestScope.ts';
export type RecordValue = Record<string, unknown>;
export function object(value: unknown): RecordValue {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error('Invalid provider object');
  return value as RecordValue;
}
export function tokens(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw Error('Invalid provider usage');
  return value as number;
}
/** Bounded SSE frame reader shared by provider streams. Yields each frame's JSON data and optional event name. */
export async function* readSseFrames(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
): AsyncGenerator<{ name: string; data: RecordValue }> {
  const reader = body.getReader(),
    decoder = new TextDecoder('utf-8', { fatal: true });
  let buffer = '',
    data: string[] = [],
    name = '',
    bytes = 0,
    frameLength = 0;
  function readLine(line: string): { name: string; data: RecordValue } | undefined {
    if (line === '') {
      if (!data.length) {
        name = '';
        frameLength = 0;
        return;
      }
      const frame = { name, data: object(JSON.parse(data.join('\n'))) };
      data = [];
      name = '';
      frameLength = 0;
      return frame;
    }
    frameLength += line.length;
    if (frameLength > 1048576) throw Error('Provider frame too large');
    if (line.startsWith(':')) return;
    const colon = line.indexOf(':'),
      field = colon < 0 ? line : line.slice(0, colon);
    const raw = colon < 0 ? '' : line.slice(colon + 1),
      value = raw.startsWith(' ') ? raw.slice(1) : raw;
    if (field === 'data') data.push(value);
    if (field === 'event') name = value;
  }
  try {
    for (;;) {
      const { done, value } = await awaitWithSignal(reader.read(), signal);
      if (value) {
        bytes += value.byteLength;
        if (bytes > 4194304) throw Error('Provider stream too large');
      }
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      while (true) {
        const match = /[\r\n]/.exec(buffer);
        if (!match) break;
        const index = match.index;
        if (!done && buffer[index] === '\r' && index === buffer.length - 1) break;
        const line = buffer.slice(0, index),
          width = buffer[index] === '\r' && buffer[index + 1] === '\n' ? 2 : 1;
        buffer = buffer.slice(index + width);
        const event = readLine(line);
        if (event) yield event;
      }
      if (buffer.length + frameLength > 1048576) throw Error('Provider frame too large');
      if (done) {
        if (buffer || data.length) throw Error('Truncated provider event');
        break;
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
