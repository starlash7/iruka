import type { ModelService } from '../core/interfaces.ts';
import type { SafetyService } from '../chat/safety.ts';
import { readOpenAIStream } from './openaiStream.ts';
import { createProviderModel } from './providerModel.ts';
export interface OpenAISettings {
  apiKey: string;
  modelId: string;
  timeoutMs: number;
  maxOutputTokens: number;
  maxOutputCharacters: number;
  safety: SafetyService;
  fetch: typeof globalThis.fetch;
}
/** Internal constructor; initialize through createModelRuntime to validate configuration. */
export function createOpenAIModel(settings: OpenAISettings): ModelService {
  return createProviderModel({
    ...settings,
    readStream: readOpenAIStream,
    buildRequest: (input) => ({
      url: 'https://api.openai.com/v1/responses',
      headers: { authorization: `Bearer ${settings.apiKey}` },
      body: JSON.stringify({
        model: settings.modelId,
        input,
        stream: true,
        store: false,
        background: false,
        reasoning: { effort: 'none' },
        truncation: 'disabled',
        max_output_tokens: settings.maxOutputTokens,
      }),
    }),
  });
}
