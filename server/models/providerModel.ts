import type { ModelService, ModelEvent } from '../core/interfaces.ts';
import { ApiError } from '../core/errors.ts';
import { requireSafeText, type SafetyService } from '../chat/safety.ts';
import { awaitWithSignal } from './requestScope.ts';
export type ModelMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export interface ProviderRequest {
  url: string;
  headers: Record<string, string>;
  body: string;
}
export interface ProviderModelSettings {
  timeoutMs: number;
  maxOutputCharacters: number;
  safety: SafetyService;
  fetch: typeof globalThis.fetch;
  /** Builds the fixed provider request from contract fields only; no caller-controlled URL, model or tools. */
  buildRequest: (messages: ModelMessage[]) => ProviderRequest;
  readStream: (
    body: ReadableStream<Uint8Array>,
    signal: AbortSignal,
    maxCharacters: number,
  ) => AsyncIterable<ModelEvent>;
}
/** Shared streaming wrapper: input/output safety, timeout, cancellation and provider-error hiding. */
export function createProviderModel(settings: ProviderModelSettings): ModelService {
  return {
    async *stream({ messages, signal: external }) {
      const controller = new AbortController(),
        signal = AbortSignal.any([external, controller.signal]);
      const timer = setTimeout(() => controller.abort(), settings.timeoutMs);
      let response: Response | undefined;
      try {
        signal.throwIfAborted();
        if (
          !Array.isArray(messages) ||
          !messages.length ||
          messages.some(
            (m) =>
              !m ||
              !['system', 'user', 'assistant'].includes(m.role) ||
              typeof m.content !== 'string',
          )
        )
          throw Error('Invalid model input');
        const input = messages.map(({ role, content }) => ({ role, content })) as ModelMessage[];
        const request = settings.buildRequest(input);
        if (new TextEncoder().encode(request.body).byteLength > 2097152)
          throw Error('Model request too large');
        await awaitWithSignal(
          requireSafeText(settings.safety, input.map((m) => m.content).join('\n'), 'input'),
          signal,
        );
        signal.throwIfAborted();
        // Claude sometimes ends its turn after thinking, with no text. Nothing has been sent on by then, so it is asked once more.
        for (let output = '', asked = 0; !output;) {
          if (++asked > 2) throw Error('Empty provider response');
          const pending = settings
            .fetch(request.url, {
              method: 'POST',
              redirect: 'error',
              signal,
              headers: {
                ...request.headers,
                'content-type': 'application/json',
                accept: 'text/event-stream',
              },
              body: request.body,
            })
            .then((value) => {
              if (signal.aborted) void value.body?.cancel().catch(() => {});
              return value;
            });
          response = await awaitWithSignal(pending, signal);
          if (
            !response.ok ||
            !response.headers.get('content-type')?.toLowerCase().startsWith('text/event-stream') ||
            !response.body
          )
            throw Error('Provider request failed');
          for await (const event of settings.readStream(
            response.body,
            signal,
            settings.maxOutputCharacters,
          )) {
            if (event.type === 'delta') output += event.text;
            else if (!output) break;
            else await awaitWithSignal(requireSafeText(settings.safety, output, 'output'), signal);
            signal.throwIfAborted();
            yield event;
          }
        }
      } catch (error) {
        if (external.aborted) throw new DOMException('Model request cancelled', 'AbortError');
        if (controller.signal.aborted)
          throw new ApiError('SERVICE_UNAVAILABLE', '모델 응답 시간이 초과됐어요.');
        if (error instanceof ApiError && error.code === 'FORBIDDEN')
          throw new ApiError('FORBIDDEN', '안전 기준에 따라 이 내용을 처리할 수 없어요.');
        // Never expose provider bodies, messages, request headers or original Error.cause.
        throw new ApiError('SERVICE_UNAVAILABLE', '모델 응답을 처리하지 못했어요.');
      } finally {
        clearTimeout(timer);
        controller.abort();
        if (response?.body && !response.body.locked) void response.body.cancel().catch(() => {});
      }
    },
  };
}
