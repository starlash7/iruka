import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  createModelRuntime,
  type ModelProvider,
  type NamedSafetyPolicy,
  type ModelRuntimeOptions,
} from '../models/index.ts';
import { createModelCatalog, type ModelEntry } from '../models/catalog.ts';
import { getStylePreset } from '../models/stylePresets.ts';
import { getLocalPolicy } from './localPolicy.ts';
import type { ProductOptions } from './index.ts';

/** provider defaults to openai for existing configurations. */
type ModelOptions = Omit<ModelRuntimeOptions, 'apiKey' | 'fetch' | 'provider'> & {
  provider?: ModelProvider;
};
const keyNames: Record<ModelProvider, string> = {
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  gemini: 'GEMINI_API_KEY',
};
/** style is a preset id from server/models/stylePresets.ts. */
type CatalogEntryOptions = Omit<ModelOptions, 'safety'> & { name: string; style?: string };
/** Several selectable models share one safety service. summaryModelId picks the model for background summaries. */
type CatalogOptions = {
  safety: NamedSafetyPolicy;
  summaryModelId?: string;
  models: Record<string, CatalogEntryOptions>;
};
type LoadOptions = () => Promise<{
  createOptions: () => ModelOptions | CatalogOptions | Promise<ModelOptions | CatalogOptions>;
}>;
const isCatalog = (options: ModelOptions | CatalogOptions): options is CatalogOptions =>
  'models' in options;
/** Local composition only. No provider is called while loading configuration. */
export async function getLocalModelRuntime(
  env: NodeJS.ProcessEnv,
  loadOptions: LoadOptions = () => import(pathToFileURL(resolve('.context/model-runtime.ts')).href),
): Promise<Partial<ProductOptions>> {
  if (env.LOCAL_LIVE_MODEL !== '1') return getLocalPolicy(env);
  if (env.NODE_ENV === 'production' || env.VERCEL)
    throw new Error('LOCAL_LIVE_MODEL is local-only');
  if (env.LOCAL_TEST_CHAT === '1') throw new Error('Choose live model or deterministic test model');
  if (!Object.values(keyNames).some((name) => env[name]?.trim()))
    throw new Error(
      'A provider API key (OPENAI_API_KEY, ANTHROPIC_API_KEY or GEMINI_API_KEY) is required for the explicit local runtime',
    );
  // Only explicit policy fields are accepted; key/transport cannot come from the configuration module.
  const build = (options: ModelOptions) => {
    const provider = options.provider ?? 'openai',
      apiKey = env[keyNames[provider]]?.trim();
    if (!apiKey)
      throw new Error(`${keyNames[provider]} is required for the explicit local runtime`);
    return createModelRuntime({
      provider,
      modelId: options.modelId,
      timeoutMs: options.timeoutMs,
      maxOutputTokens: options.maxOutputTokens,
      policy: options.policy,
      safety: options.safety,
      apiKey,
    });
  };
  try {
    const options = await (await loadOptions()).createOptions();
    if (!isCatalog(options)) return build(options);
    const entries: Record<string, ModelEntry> = {};
    for (const [id, entry] of Object.entries(options.models ?? {})) {
      const runtime = build({ ...entry, safety: options.safety });
      const policy = runtime.models[entry.modelId];
      entries[id] = {
        name: entry.name,
        model: runtime.model,
        policy:
          entry.style === undefined ? policy : { ...policy, style: getStylePreset(entry.style) },
      };
    }
    // Each entry above already validated the shared safety policy.
    return {
      ...createModelCatalog(entries, { summaryModelId: options.summaryModelId }),
      safety: { check: options.safety.check.bind(options.safety) },
    };
  } catch {
    throw new Error(
      'Local model configuration is missing or invalid; configure .context/model-runtime.ts with an explicit safety and credit policy',
    );
  }
}
