import { parseStoryLine } from '../media/storyLine.ts';
export interface CastMember {
  name: string;
  imageUrl: string | null;
  caption?: string;
}
/** The pictured character who spoke last. Lines by anyone without a single matching portrait change nothing. */
export function currentSpeaker(
  texts: readonly string[],
  cast: readonly CastMember[] = [],
): CastMember | null {
  for (let index = texts.length - 1; index >= 0; index--)
    for (const line of texts[index].split('\n').reverse()) {
      const parsed = parseStoryLine(line);
      if (parsed.kind !== 'dialogue') continue;
      const matches = cast.filter((member) => member.name === parsed.speaker);
      if (matches.length === 1 && matches[0].imageUrl) return matches[0];
    }
  return null;
}
