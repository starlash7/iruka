import type { NamedSafetyPolicy } from '../models/index.ts';
/** Categories that block a turn. Story violence alone is allowed; adult and harmful-instruction content is not. */
const blocked = [
  'sexual',
  'sexual/minors',
  'self-harm/intent',
  'self-harm/instructions',
  'illicit/violent',
  'hate/threatening',
  'harassment/threatening',
];
/** OpenAI moderation (no per-call cost). Provider failure throws, so the turn fails closed and refunds credits. */
export function createOpenAIModeration(
  apiKey: string,
  fetch: typeof globalThis.fetch = globalThis.fetch,
): NamedSafetyPolicy {
  return {
    id: 'openai-omni-moderation',
    async check(text) {
      if (!text.trim()) return true;
      const response = await fetch('https://api.openai.com/v1/moderations', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'omni-moderation-latest', input: text.slice(0, 100000) }),
      });
      if (!response.ok) throw Error('Moderation unavailable');
      const result = (
        (await response.json()) as { results?: Array<{ categories?: Record<string, boolean> }> }
      ).results?.[0]?.categories;
      if (!result) throw Error('Moderation unavailable');
      return !blocked.some((category) => result[category] === true);
    },
  };
}
