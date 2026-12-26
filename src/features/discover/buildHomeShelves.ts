import { language, t, tagLabel } from '../../shared/language.ts';
import { storyName } from '../media/storyArt.ts';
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
/** Stories written in English carry this tag; readers using the English screens see them first. */
const englishTag = 'English',
  isEnglish = (work: PublicWorkDto) => work.tags.includes(englishTag);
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
/** One edition of each story: the one in the reader's language where there is one. */
function ownEditions(works: readonly PublicWorkDto[]) {
  const story = (work: PublicWorkDto) => storyName(work.coverUrl) ?? work.id,
    own = (work: PublicWorkDto) => isEnglish(work) === (language() === 'en'),
    told = new Set(works.filter(own).map(story));
  return (list: readonly PublicWorkDto[]) =>
    list.filter((work) => own(work) || !told.has(story(work)));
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
  const inEnglish = language() === 'en',
    own = ownEditions(works),
    english = uniqueWorks(works.filter(isEnglish)),
    // On the English screens those stories already have the first shelf.
    below = (list: readonly PublicWorkDto[]) =>
      own(list).filter((work) => !inEnglish || !isEnglish(work)),
    rest = below(works),
    official: HomeShelf = {
      id: 'only',
      layout: 'wide',
      title: t('오직 Iruka에서만'),
      works: uniqueWorks(below(only)),
      moreHref: `/tags/${encodeURIComponent(officialTag)}`,
    };
  const shelves: HomeShelf[] = [
    ...(inEnglish
      ? [
          {
            id: 'english',
            // Three covers leave half of a computer's row empty; three large cards fill it.
            layout: english.length > 3 ? ('poster' as const) : ('wide' as const),
            title: t('영어로 읽을 수 있는 이야기'),
            works: english,
            moreHref: `/tags/${englishTag}`,
          },
        ]
      : [official]),
    {
      id: 'ranking',
      layout: 'rank',
      title: t('이번 주 대화가 많았던 이야기'),
      works: uniqueWorks(ranking),
      moreHref: '/ranking',
    },
    {
      id: 'new',
      layout: 'poster',
      title: t('새로 공개된 이야기'),
      works: uniqueWorks(rest),
      moreHref: '/search',
    },
    // Lower on the English screens: two shelves of large cards in a row would read as one, and one or two cards leave a hole.
    ...(inEnglish && official.works.length > 2 ? [official] : []),
    ...getUsefulTags(rest)
      .filter(({ count }) => count >= tagShelfMinimum)
      .slice(0, tagShelfCount)
      .map(({ tag }, index): HomeShelf => ({
        id: `tag:${tag}`,
        layout: index % 2 ? 'poster' : 'spotlight',
        title: t('{tag} 이야기', { tag: tagLabel(tag) }),
        tag,
        works: uniqueWorks(rest.filter((work) => work.tags.includes(tag))),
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
 * Language editions (/stories/name and /stories/name-en) share their art, so only the first one is shown. */
export function pickBannerWorks(works: readonly PublicWorkDto[], failed: readonly string[] = []) {
  const rank = (work: PublicWorkDto) =>
    (language() === 'en' && isEnglish(work) ? -4 : 0) +
    (work.tags.includes(officialTag) ? 0 : 2) +
    (work.endingCount > 0 ? 0 : 1);
  const story = (work: PublicWorkDto) => storyName(work.coverUrl) ?? work.id,
    seen = new Set<string>();
  return [...works]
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
