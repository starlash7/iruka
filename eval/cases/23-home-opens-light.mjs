import { readFile, readdir, stat } from 'node:fs/promises';
const root = new URL('../../', import.meta.url),
  read = (file) => readFile(new URL(file, root), 'utf8'),
  size = async (url) =>
    (await stat(new URL(`public${url}`, root)).catch(() => ({ size: Infinity }))).size;
const kb = 1024;
export default {
  title: '홈과 작품 화면은 가벼운 그림과 글꼴로 열리고, 아래 안내는 막힌 곳으로 보내지 않는다',
  input:
    '시드 작품의 표지·대표 그림·인물 그림 주소를 화면이 쓰는 함수에 넣고, 글꼴 파일과 화면 아래 안내를 읽는다.',
  expected:
    '작은 화면용 그림이 있고 표지는 90KB, 대표 그림은 150KB를 넘지 않는다. 글꼴은 조각 하나가 80KB 이하이고 필요한 조각만 받는다. 회사 이름은 UNIT TX이고, 로그인을 요구하는 문서와 받을 수 없는 메일로 가는 링크가 없다.',
  criteria: {
    everyPictureHasSizes: '시드 작품의 모든 그림에 화면 크기별 파일이 있는가?',
    coversLight: '작은 표지와 인물 그림이 모두 90KB 이하인가?',
    bannersLight: '작은 대표 그림과 장면 그림이 모두 150KB 이하인가?',
    otherPicturesUntouched: '작가가 올린 그림과 외부 그림은 주소가 그대로인가?',
    fontInPieces: '글꼴 조각이 50개 이상이고 모두 80KB 이하이며 글자 범위가 적혀 있는가?',
    filesStayCached: '그림과 글꼴을 브라우저가 다시 쓰게 하는 설정이 있는가?',
    companyName: '화면 아래 회사 이름이 UNIT TX이고 Iruka Labs, Inc.가 없는가?',
    noDeadLinks: 'docs.playiruka.space와 hello@playiruka.space 링크가 0개인가?',
  },
  async run() {
    const { storyArt } = await import('../../src/features/media/storyArt.ts').catch(() => ({
      storyArt: (url) => ({ src: url }),
    }));
    const urls = [];
    for (const slug of await readdir(new URL('seed/works/', root))) {
      const {
        coverUrl,
        characters = [],
        gallery = [],
      } = JSON.parse(await read(`seed/works/${slug}/presentation.json`));
      urls.push(
        coverUrl,
        ...characters.map((item) => item.imageUrl),
        ...gallery.map((item) => item.imageUrl),
      );
    }
    const pictures = [...new Set(urls.filter((url) => url?.startsWith('/stories/')))],
      files = (url) =>
        (storyArt(url).srcSet ?? '')
          .split(', ')
          .filter(Boolean)
          .map((item) => item.split(' ')[0]);
    const sizes = await Promise.all(
        pictures.map(async (url) => ({
          banner: /\/(banner|intro-[\w-]+|opening|synopsis)\.\w+$/.test(url),
          all: await Promise.all(files(url).map(size)),
        })),
      ),
      small = (banner) =>
        sizes.filter((item) => item.banner === banner).map((item) => item.all[0] ?? Infinity);
    const css = await read('src/pretendard.css').catch(() => ''),
      pieces = [...css.matchAll(/url\('([^']+)'\)/g)].map((match) => match[1]),
      pieceSizes = await Promise.all(pieces.map(size));
    const headers = JSON.parse(await read('vercel.json')).headers,
      cached = (path) =>
        headers.some(
          (item) =>
            item.source.startsWith(path) &&
            item.headers.some(
              (header) => header.key === 'Cache-Control' && /max-age=[1-9]/.test(header.value),
            ),
        );
    const footer = await read('src/ui/SiteFooter.tsx'),
      uploads = [
        '/api/studio/media/a/b',
        'https://example.com/cover.jpg',
        '/illustrations/story-portal-v1.jpg',
      ];
    return {
      everyPictureHasSizes:
        pictures.length >= 90 &&
        sizes.every((item) => item.all.length >= 2 && item.all.every(Number.isFinite)),
      coversLight: small(false).every((bytes) => bytes <= 90 * kb),
      bannersLight: small(true).every((bytes) => bytes <= 150 * kb),
      otherPicturesUntouched: uploads.every((url) => {
        const art = storyArt(url);
        return art.src === url && !art.srcSet;
      }),
      fontInPieces:
        pieces.length >= 50 &&
        pieceSizes.every((bytes) => bytes <= 80 * kb) &&
        css.split('unicode-range').length - 1 === pieces.length,
      filesStayCached: cached('/stories/') && cached('/fonts/'),
      companyName: footer.includes('UNIT TX') && !footer.includes('Iruka Labs'),
      noDeadLinks: !/docs\.playiruka\.space|hello@playiruka\.space/.test(footer),
    };
  },
};
