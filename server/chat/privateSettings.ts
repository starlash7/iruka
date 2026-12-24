import type { PrivateWorkConfig, PublicWorkSnapshot } from '../../src/shared/contracts.ts';
import { normalize } from './privateOutput.ts';
/** Author-only text must never be returned verbatim by a model. Ending title/text are
 * intentional output. Short example lines are imitation targets and short episode
 * guides describe what the scene should say, so only long passages of either are guarded; IDs and image URLs are separately projected/validated.
 * Words the reader can already see (a choice label reused as an ending condition) are not secrets. */
export function getPrivateTexts(
  config: Partial<PrivateWorkConfig>,
  snapshot: Partial<PublicWorkSnapshot> = {},
): string[] {
  const visible = normalize(JSON.stringify(snapshot));
  return [
    config.systemPrompt ?? '',
    config.outputRules ?? '',
    config.statusTemplate ?? '',
    ...(config.characterSettings?.flatMap((c) => [c.description, c.speechStyle]) ?? []),
    ...(config.openingContexts?.map((o) => o.hiddenContext) ?? []),
    ...(config.examples
      ?.flatMap((e) => [e.user, e.assistant])
      .filter((text) => text.length >= 64) ?? []),
    ...(config.episodeGuides?.map((g) => g.direction).filter((text) => text.length >= 64) ?? []),
    ...(config.lorebook?.map((e) => e.content) ?? []),
    ...(config.endings?.map((e) => e.condition) ?? []),
  ].filter((text) => !visible.includes(normalize(text)));
}
