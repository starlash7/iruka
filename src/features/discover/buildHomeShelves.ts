import { language, t, tagLabel } from '../../shared/language.ts';
import { storyName } from '../media/storyArt.ts';
import { englishTag, isEnglish, isOwnLanguage, ownEditions } from './editions.ts';
import { officialTag, type PublicWorkDto } from '../../shared/contracts.ts';
/** wide: key-art cards. rank: big numbers, real activity only. poster: covers. spotlight: one lead work beside covers. */
export type ShelfLayout = 'wide' | 'rank' | 'poster' | 'spotlight';
export interface HomeShelf {
  id: string;
  layout?: ShelfLayout;
  title: string;
  works: PublicWorkDto[];
  moreHref?: string;
  tag?: string;
}
const shelfSize = 20,
  tagShelfCount = 3,
  tagShelfMinimum = 3,
  rankShelfMinimum = 3,
  tagShelfMaximumShare = 0.8;
function uniqueWorks(works: readonly PublicWorkDto[]) {
  const seen = new Set<string>();
  return works.filter((work) => !seen.has(work.id) && seen.add(work.id)).slice(0, shelfSize);
}
/** Tags most common first. A tag on nearly every work (회차형) tells readers nothing, so it is left out.
 * English editions repeat the genres in English (Romance beside 로맨스) and have their own shelf, so they are not counted. */
export function getUsefulTags(all: readonly PublicWorkDto[]) {
  const works = all.filter((work) => !isEnglish(work)),
    counts = new Map<string, number>();
  for (const work of works)
    for (const tag of new Set(work.tags))
      if (tag !== officialTag) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  // With only a few works every shared tag is on most of them; the share says something only on a real shelf.
  return [...counts]
    .filter(([, count]) => works.length < 10 || count <= works.length * tagShelfMaximumShare)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
    .map(([tag, count]) => ({ tag, count }));
}
/** Home shelves in product order: curated official works, real 7-day activity, new works, then popular tags.
 * Shelves without real works are omitted; a ranking of one or two works says nothing, so it waits for three. */
export function buildHomeShelves({
  works,
  only,
  ranking,
}: {
  works: readonly PublicWorkDto[];
  only: readonly PublicWorkDto[];
  ranking: readonly PublicWorkDto[];
}): HomeShelf[] {
  const own = ownEditions(works),
    readable = own.filter(isOwnLanguage),
    ranked: HomeShelf = {
      id: 'ranking',
      layout: 'rank',
      title: t('이번 주 대화가 많았던 이야기'),
      works: uniqueWorks(ownEditions(ranking, works).filter(isOwnLanguage)),
      moreHref: '/ranking',
    };
  const shelves: HomeShelf[] =
    language() === 'en'
      ? [
          {
            id: 'english',
            // Three covers leave half of a computer's row empty; three large cards fill it.
            layout: readable.length > 3 ? 'poster' : 'wide',
            title: t('영어로 읽을 수 있는 이야기'),
            works: uniqueWorks(readable),
            moreHref: `/tags/${englishTag}`,
          },
          ranked,
          // One shelf that says so, instead of Korean titles under every heading.
          {
            id: 'korean',
            layout: 'poster',
            title: t('한국어로 읽을 수 있는 이야기'),
            works: uniqueWorks(own.filter((work) => !isOwnLanguage(work))),
            moreHref: '/search',
          },
        ]
      : [
          {
            id: 'only',
            layout: 'wide',
            title: t('오직 Iruka에서만'),
            works: uniqueWorks(ownEditions(only, works)),
            moreHref: `/tags/${encodeURIComponent(officialTag)}`,
          },
          ranked,
          {
            id: 'new',
            layout: 'poster',
            title: t('새로 공개된 이야기'),
            works: uniqueWorks(own),
            moreHref: '/search',
          },
          ...getUsefulTags(own)
            .filter(({ count }) => count >= tagShelfMinimum)
            .slice(0, tagShelfCount)
            .map(({ tag }, index): HomeShelf => ({
              id: `tag:${tag}`,
              layout: index % 2 ? 'poster' : 'spotlight',
              title: t('{tag} 이야기', { tag: tagLabel(tag) }),
              tag,
              works: uniqueWorks(own.filter((work) => work.tags.includes(tag))),
              moreHref: `/tags/${encodeURIComponent(tag)}`,
            })),
        ];
  return shelves.filter(
    (shelf) => shelf.works.length >= (shelf.layout === 'rank' ? rankShelfMinimum : 1),
  );
}
export const safeUrl = (url?: string | null) => !!url && /^(https?:\/\/|\/[^/])/.test(url);
const bannerSize = 6;
/** Banner works: official first, then works with endings; otherwise newest order is kept.
 * Only what the reader can read, and each story once: two works may share the art of one story. */
export function pickBannerWorks(works: readonly PublicWorkDto[], failed: readonly string[] = []) {
  const rank = (work: PublicWorkDto) =>
    (work.tags.includes(officialTag) ? 0 : 2) + (work.endingCount > 0 ? 0 : 1);
  const story = (work: PublicWorkDto) => storyName(work.coverUrl) ?? work.id,
    seen = new Set<string>();
  const own = ownEditions(works),
    readable = own.filter(isOwnLanguage);
  return (readable.length ? readable : own)
    .sort((a, b) => rank(a) - rank(b))
    .filter(
      (work) =>
        work.publishedVersionId &&
        safeUrl(work.coverUrl) &&
        !failed.includes(work.id) &&
        !seen.has(story(work)) &&
        seen.add(story(work)),
    )
    .slice(0, bannerSize);
}
