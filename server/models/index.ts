import type { ModelService } from '../core/interfaces.ts';
import { ApiError } from '../core/errors.ts';
import type { ChatPolicy } from '../chat/index.ts';
import type { SafetyService } from '../chat/safety.ts';
import { createOpenAIModel } from './openai.ts';
import { createAnthropicModel } from './anthropic.ts';
import { createGeminiModel } from './gemini.ts';
export interface NamedSafetyPolicy extends SafetyService {
  id: string;
}
export type ModelProvider = 'openai' | 'anthropic' | 'gemini';
export interface ModelRuntimeOptions {
  provider: ModelProvider;
  apiKey: string;
  modelId: string;
  timeoutMs: number;
  maxOutputTokens: number;
  policy: ChatPolicy;
  safety: NamedSafetyPolicy;
  /** Fixture transport injection. Omit only in an explicitly approved live composition. */
  fetch?: typeof globalThis.fetch;
}
export type OpenAIRuntimeOptions = Omit<ModelRuntimeOptions, 'provider'>;
export interface ModelRuntime {
  model: ModelService;
  safety: SafetyService;
  models: Readonly<Record<string, ChatPolicy>>;
}
export type OpenAIRuntime = ModelRuntime;
/** Server-owned model ids only (never caller input). OpenAI stays pinned; Claude/Gemini ids follow vendor naming. */
const providers = {
  openai: {
    acceptsModel: (id: string) => id === 'gpt-5.4-mini',
    maxContextTokens: 400000,
    create: createOpenAIModel,
  },
  anthropic: {
    acceptsModel: (id: string) => /^claude-[a-z0-9-]{1,60}$/.test(id),
    maxContextTokens: 200000,
    create: createAnthropicModel,
  },
  gemini: {
    acceptsModel: (id: string) => /^gemini-[a-z0-9.-]{1,60}$/.test(id),
    maxContextTokens: 1000000,
    create: createGeminiModel,
  },
} as const;
/** Server-only, explicit configuration. Never reads environment or falls back to a test model. */
export function createModelRuntime(options: ModelRuntimeOptions): ModelRuntime {
  const validInteger = (value: unknown, min: number, max: number) =>
    Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
  const p = options?.policy,
    provider =
      options && Object.hasOwn(providers, options.provider)
        ? providers[options.provider]
        : undefined;
  if (
    typeof window !== 'undefined' ||
    !options ||
    !provider ||
    typeof options.apiKey !== 'string' ||
    !options.apiKey.trim() ||
    /\s/.test(options.apiKey) ||
    typeof options.modelId !== 'string' ||
    !provider.acceptsModel(options.modelId) ||
    !validInteger(options.timeoutMs, 1, 55000) ||
    !validInteger(options.maxOutputTokens, 1, 128000) ||
    !p ||
    !validInteger(p.maxContextTokens, 1, provider.maxContextTokens - options.maxOutputTokens) ||
    !validInteger(p.maxOutputCharacters, 1, 200000) ||
    !validInteger(p.reservedCredits, 1, Number.MAX_SAFE_INTEGER) ||
    typeof p.actualCredits !== 'function' ||
    !options.safety ||
    typeof options.safety.id !== 'string' ||
    !options.safety.id.trim() ||
    typeof options.safety.check !== 'function' ||
    (options.fetch !== undefined && typeof options.fetch !== 'function')
  )
    throw new ApiError('SERVICE_UNAVAILABLE', '실제 모델과 안전 정책 설정이 필요해요.');
  const policy: ChatPolicy = Object.freeze({ ...p });
  const safety: SafetyService = { check: options.safety.check.bind(options.safety) };
  const model = provider.create({
    apiKey: options.apiKey,
    modelId: options.modelId,
    timeoutMs: options.timeoutMs,
    maxOutputTokens: options.maxOutputTokens,
    maxOutputCharacters: p.maxOutputCharacters,
    safety,
    fetch: options.fetch ?? globalThis.fetch,
  });
  return { model, safety, models: Object.freeze({ [options.modelId]: policy }) };
}
export function createOpenAIRuntime(options: OpenAIRuntimeOptions): ModelRuntime {
  return createModelRuntime({ ...options, provider: 'openai' });
}
