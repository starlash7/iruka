import { language } from '../../shared/language.ts';
import type { PublicWorkDto } from '../../shared/contracts.ts';
import { storyName } from '../media/storyArt.ts';

/** Stories written in English carry this tag; every other work is Korean. */
export const englishTag = 'English';
export const isEnglish = (work: PublicWorkDto) => work.tags.includes(englishTag);
/** Written in the language of the screens. */
export const isOwnLanguage = (work: PublicWorkDto) => isEnglish(work) === (language() === 'en');

/** The same story in the reader's language, looked up in `all`; the work itself when there is none. */
export function ownEdition<T extends PublicWorkDto>(work: T, all: readonly PublicWorkDto[]) {
  const name = storyName(work.coverUrl);
  return isOwnLanguage(work) || !name
    ? work
    : (all.find((other) => isOwnLanguage(other) && storyName(other.coverUrl) === name) ?? work);
}
/** Each story once, in the reader's language where there is one. The order stays. */
export function ownEditions(
  works: readonly PublicWorkDto[],
  all: readonly PublicWorkDto[] = works,
): PublicWorkDto[] {
  const seen = new Set<string>();
  return works
    .map((work) => ownEdition(work, all))
    .filter((work) => !seen.has(work.id) && seen.add(work.id));
}
/** For lists without a meaning in their order: what the reader can read comes first. */
export const ownLanguageFirst = (works: readonly PublicWorkDto[]) => [
  ...works.filter(isOwnLanguage),
  ...works.filter((work) => !isOwnLanguage(work)),
];
/** Conversations in the language of the screens; all of them when there are none, so a reader never loses the way back. */
export function ownChats<T extends { coverUrl: string | null }>(chats: readonly T[]) {
  const own = chats.filter(
    ({ coverUrl }) => /^\/stories\/[\w-]+-en\//.test(coverUrl ?? '') === (language() === 'en'),
  );
  return own.length ? own : chats;
}
