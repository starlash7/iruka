import type { ModelService } from '../core/interfaces.ts';
import type { SafetyService } from '../chat/safety.ts';
import { readAnthropicStream } from './anthropicStream.ts';
import { createProviderModel, type ModelMessage } from './providerModel.ts';
export interface AnthropicSettings {
  apiKey: string;
  modelId: string;
  timeoutMs: number;
  maxOutputTokens: number;
  maxOutputCharacters: number;
  safety: SafetyService;
  fetch: typeof globalThis.fetch;
}
/** System messages become the top-level system prompt, except one right after the reader's last message: Claude 5.5 reads
 * it in place as the direction for this turn. Adjacent same-role turns are joined. */
export function toAnthropicMessages(input: ModelMessage[]) {
  const direction =
      input.at(-1)?.role === 'system' && input.at(-2)?.role === 'user' ? input.at(-1)! : null,
    rest = direction ? input.slice(0, -1) : input;
  const system = rest
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');
  const messages: ModelMessage[] = [];
  for (const m of rest) {
    if (m.role === 'system') continue;
    const last = messages.at(-1);
    if (last?.role === m.role) last.content += `\n\n${m.content}`;
    else messages.push({ role: m.role, content: m.content });
  }
  return { system, messages: direction ? [...messages, direction] : messages };
}
/** Low effort keeps the wait and the cost of a chat turn small; thinking still counts toward max_tokens.
 * Internal constructor; initialize through createModelRuntime to validate configuration. */
export function createAnthropicModel(settings: AnthropicSettings): ModelService {
  return createProviderModel({
    ...settings,
    readStream: readAnthropicStream,
    buildRequest: (input) => {
      const { system, messages } = toAnthropicMessages(input);
      return {
        url: 'https://api.anthropic.com/v1/messages',
        headers: { 'x-api-key': settings.apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: settings.modelId,
          max_tokens: settings.maxOutputTokens,
          stream: true,
          output_config: { effort: 'low' },
          ...(system ? { system } : {}),
          messages,
        }),
      };
    },
  });
}
