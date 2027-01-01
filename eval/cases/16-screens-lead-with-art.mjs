import { access, readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { buildHomeShelves, pickBannerWorks } from '../../src/features/discover/buildHomeShelves.ts';
import { storyName } from '../../src/features/media/storyArt.ts';
import { setLanguage } from '../../src/shared/language.ts';
const exists = (url) =>
  access(new URL(`../../public${url}`, import.meta.url)).then(
    () => true,
    () => false,
  );
const styles = new URL('../../src/features/discover/', import.meta.url);
/** One lost brace silently drops every desktop rule after it; the build does not complain. */
async function closes(file) {
  const css = (await readFile(new URL(file, styles), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  return css.split('{').length === css.split('}').length;
}
export default {
  title: '홈은 줄마다 모양이 다르고, 모든 작품이 큰 배너 그림을 갖는다',
  input: '시드 작품 전체로 홈을 열고, 작품 상세를 하나씩 연다.',
  expected:
    '붙어 있는 두 줄의 배치가 같지 않다. 순위 숫자는 실제 집계가 있을 때만 나온다. 큰 그림을 쓰는 자리마다 배너 파일이 있다.',
  criteria: {
    neighboursDiffer: '붙어 있는 두 줄의 배치가 서로 다른가?',
    enoughLayouts: '홈에 배치가 세 가지 이상 있는가?',
    rankNeedsData: '집계가 없으면 순위 줄이 없고, 있으면 순위 줄 하나만 숫자를 다는가?',
    thinRankHidden:
      '집계된 작품이 두 개뿐이면 순위 줄을 숨기고, 세 개부터 보여 주는가? 한 이야기의 두 언어판은 하나로 세는가?',
    bannerArtDiffers: '홈 배너 여섯 작품의 그림이 서로 다른가? (언어판은 하나만)',
    oneEdition:
      '영어판과 한국어판이 다 있는 이야기는 읽는 언어의 것만 나오고, 영어 홈에서는 영어 줄의 이야기가 아래 줄에 다시 나오지 않고 한국어뿐인 이야기는 한 줄에 모이는가(20편까지)? 한 언어뿐인 이야기는 그대로 나오는가?',
    stylesClose: '화면 CSS 파일마다 여는 괄호와 닫는 괄호 수가 같은가?',
    worksHaveBanner: '모든 작품 상세에 쓸 배너 주소와 파일이 있는가?',
  },
  async run(world) {
    const { api } = world.reader('case-16'),
      works = await api.listWorks(),
      only = await api.listWorks({ tag: 'Iruka ONLY' });
    const quiet = buildHomeShelves({ works, only, ranking: [] }),
      busy = buildHomeShelves({ works, only, ranking: works.slice(0, 5) });
    const differ = (shelves) =>
      shelves.every(
        (shelf, index) => !!shelf.layout && shelf.layout !== shelves[index - 1]?.layout,
      );
    const details = await Promise.all(works.map((work) => api.getWork(work.id)));
    return {
      neighboursDiffer: differ(quiet) && differ(busy),
      enoughLayouts: new Set(quiet.map((shelf) => shelf.layout)).size >= 3,
      rankNeedsData:
        !quiet.some((shelf) => shelf.layout === 'rank') &&
        busy
          .filter((shelf) => shelf.layout === 'rank')
          .map((shelf) => shelf.id)
          .join() === 'ranking',
      thinRankHidden: (() => {
        // The seeds share one creation time, so their order is random and two editions of one story can lead it.
        const korean = works.filter((work) => !work.tags.includes('English')),
          english = works.find((work) => work.tags.includes('English')),
          same = korean.find((work) => storyName(work.coverUrl) === storyName(english.coverUrl)),
          other = korean.find((work) => work !== same);
        return (
          [korean.slice(0, 2), [same, english, other], korean.slice(0, 3)]
            .map((ranking) =>
              buildHomeShelves({ works, only, ranking }).some((shelf) => shelf.id === 'ranking'),
            )
            .join() === 'false,false,true'
        );
      })(),
      bannerArtDiffers: await (async () => {
        const editionFirst = [...works].sort(
            (a, b) => Number(b.tags.includes('English')) - Number(a.tags.includes('English')),
          ),
          picked = pickBannerWorks(editionFirst),
          arts = await Promise.all(
            picked.map(async (work) =>
              createHash('sha256')
                .update(await readFile(new URL(`../../public${work.bannerUrl}`, import.meta.url)))
                .digest('hex'),
            ),
          );
        return picked.length === 6 && new Set(arts).size === 6;
      })(),
      oneEdition: await (async () => {
        const story = (work) => storyName(work.coverUrl),
          isEnglish = (work) => work.tags.includes('English'),
          named = (list, name) => list.some((work) => story(work) === name),
          translated = works.filter(isEnglish).map(story),
          shown = (shelves) => shelves.filter((shelf) => shelf.id !== 'ranking'),
          all = works.map(story);
        // Only the translated stories, so the order and the shelf's length do not decide what is seen.
        const editions = works.filter((work) => translated.includes(story(work))),
          fresh = (list) =>
            buildHomeShelves({ works: list, only: [], ranking: [] }).find(({ id }) => id === 'new')
              .works;
        const koreanFits =
          !shown(busy).some((shelf) => shelf.works.some(isEnglish)) &&
          fresh(editions).length === translated.length &&
          !fresh(editions).some(isEnglish) &&
          fresh(editions.filter(isEnglish)).length === translated.length;
        await setLanguage('en');
        try {
          const home = buildHomeShelves({ works, only, ranking: works.slice(0, 5) }),
            [first, ...rest] = shown(home);
          return (
            koreanFits &&
            translated.length > 0 &&
            new Set(all).size === works.length - translated.length &&
            first.id === 'english' &&
            differ(home) &&
            differ(buildHomeShelves({ works, only, ranking: [] })) &&
            // Korean titles under several headings read as a half-translated page, so they share one shelf that says so.
            rest.map((shelf) => shelf.id).join() === 'korean' &&
            rest[0].works.length === Math.min(20, works.length - 2 * translated.length) &&
            !rest.some((shelf) => translated.some((name) => named(shelf.works, name)))
          );
        } finally {
          await setLanguage('ko');
        }
      })(),
      stylesClose: (
        await Promise.all(
          (await readdir(styles)).filter((name) => name.endsWith('.css')).map(closes),
        )
      ).every(Boolean),
      worksHaveBanner: (
        await Promise.all(details.map((work) => (work.bannerUrl ? exists(work.bannerUrl) : false)))
      ).every(Boolean),
    };
  },
};
