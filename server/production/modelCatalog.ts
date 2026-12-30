import { createModelRuntime, type ModelProvider } from '../models/index.ts';
import { createModelCatalog, type ModelEntry } from '../models/catalog.ts';
import { getStylePreset } from '../models/stylePresets.ts';
import { createOpenAIModeration } from './moderation.ts';
import type { ProductOptions } from '../product/index.ts';
import { kstDay } from '../security/dailyCounter.ts';
/** Market-style flat price per turn (1 credit ≈ 10 KRW, like other Korean story-chat platforms): light models ~30,
 * mid ~100, top ~250 KRW. Ordered cheapest first; the first available entry is what readers get by default and also
 * keeps the story memory (one call per six exchanges, paid by us, see server/chat/storyMemory.ts). `paused` models stay listed but cannot be chosen: OpenAI has had no paid balance since
 * 2026-12, only its free moderation works. Remove the flag after topping up. */
const lineup: Array<{
  id: string;
  provider: ModelProvider;
  modelEnv?: string;
  name: string;
  credits: number;
  paused?: true;
}> = [
  { id: 'claude-haiku-5-5', provider: 'anthropic', name: 'Claude Haiku 5.5', credits: 3 },
  { id: 'gpt-5.4-mini', provider: 'openai', name: 'GPT-5.4 mini', credits: 3, paused: true },
  {
    id: 'gemini-flash',
    provider: 'gemini',
    modelEnv: 'GEMINI_FLASH_MODEL',
    name: 'Gemini Flash',
    credits: 3,
  },
  { id: 'claude-sonnet-5-5', provider: 'anthropic', name: 'Claude Sonnet 5.5', credits: 10 },
  {
    id: 'gemini-pro',
    provider: 'gemini',
    modelEnv: 'GEMINI_PRO_MODEL',
    name: 'Gemini Pro',
    credits: 12,
  },
  { id: 'claude-opus-5-5', provider: 'anthropic', name: 'Claude Opus 5.5', credits: 25 },
];
const policyFor = (credits: number) => ({
  maxContextTokens: 32000,
  maxOutputCharacters: 8000,
  reservedCredits: credits,
  actualCredits: () => credits,
});
const keyNames: Record<ModelProvider, string> = {
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  gemini: 'GEMINI_API_KEY',
};
/** Registers only models whose provider key (and Gemini model id) is configured. Moderation needs OPENAI_API_KEY;
 * without it no model is mounted and chat stays unavailable (503). */
export function getProductionModels(env: NodeJS.ProcessEnv): Partial<ProductOptions> {
  const daily = Number(env.DAILY_FREE_CREDITS ?? 30);
  if (!Number.isSafeInteger(daily) || daily < 0 || daily > 1000)
    throw new Error('DAILY_FREE_CREDITS must be 0-1000');
  // One grant key per KST day; repeated requests the same day are idempotent. Granted even while chat is off.
  // Accounts are free to make, so what they can cost together has a ceiling: at 30 pearls, 200 accounts are about 60,000 KRW of replies.
  const grant = daily
    ? { testGrant: { amount: daily, key: () => `daily-${kstDay()}`, perAddress: 20, perKey: 200 } }
    : {};
  // The whole lineup is always listed; models without a key (or without moderation) show as unavailable.
  const listed = {
    models: Object.fromEntries(lineup.map((item) => [item.id, policyFor(item.credits)])),
    modelNames: Object.fromEntries(lineup.map((item) => [item.id, item.name])),
    availableModelIds: [] as string[],
    ...grant,
  };
  const moderationKey = env.OPENAI_API_KEY?.trim();
  if (!moderationKey) return listed;
  const safety = createOpenAIModeration(moderationKey),
    entries: Record<string, ModelEntry> = {};
  for (const item of lineup) {
    const apiKey = env[keyNames[item.provider]]?.trim(),
      modelId = item.modelEnv ? env[item.modelEnv]?.trim() : item.id;
    if (!apiKey || !modelId || item.paused) continue;
    const runtime = createModelRuntime({
      provider: item.provider,
      apiKey,
      modelId,
      timeoutMs: 55000,
      maxOutputTokens: 4000,
      policy: policyFor(item.credits),
      safety,
    });
    entries[item.id] = {
      name: item.name,
      model: runtime.model,
      policy: { ...runtime.models[modelId], style: getStylePreset('serial-novel') },
    };
  }
  const ids = Object.keys(entries);
  if (!ids.length) return listed;
  const catalog = createModelCatalog(entries, { summaryModelId: ids[0] });
  return {
    ...catalog,
    models: { ...listed.models, ...catalog.models },
    modelNames: listed.modelNames,
    availableModelIds: ids,
    runSummaries: true,
    safety: { check: safety.check.bind(safety) },
    ...grant,
  };
}
