import type { ModelService } from '../core/interfaces.ts';
import type { SafetyService } from '../chat/safety.ts';
import { readGeminiStream } from './geminiStream.ts';
import { createProviderModel, type ModelMessage } from './providerModel.ts';
export interface GeminiSettings {
  apiKey: string;
  modelId: string;
  timeoutMs: number;
  maxOutputTokens: number;
  maxOutputCharacters: number;
  safety: SafetyService;
  fetch: typeof globalThis.fetch;
}
/** System messages become systemInstruction; assistant turns use Gemini's "model" role. */
export function toGeminiRequest(input: ModelMessage[], maxOutputTokens: number) {
  const system = input
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const m of input) {
    if (m.role === 'system') continue;
    const role = m.role === 'assistant' ? 'model' : 'user',
      last = contents.at(-1);
    if (last?.role === role) last.parts.push({ text: m.content });
    else contents.push({ role, parts: [{ text: m.content }] });
  }
  return {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents,
    generationConfig: { maxOutputTokens },
  };
}
/** Internal constructor; initialize through createModelRuntime to validate configuration. */
export function createGeminiModel(settings: GeminiSettings): ModelService {
  return createProviderModel({
    ...settings,
    readStream: readGeminiStream,
    buildRequest: (input) => ({
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.modelId)}:streamGenerateContent?alt=sse`,
      headers: { 'x-goog-api-key': settings.apiKey },
      body: JSON.stringify(toGeminiRequest(input, settings.maxOutputTokens)),
    }),
  });
}
