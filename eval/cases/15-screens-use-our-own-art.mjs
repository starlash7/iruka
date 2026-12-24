import { execFileSync } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { stateArt } from '../../src/ui/stateArt.ts';
import { genreArt, genreArtUrl } from '../../src/ui/genreArt.ts';
const root = new URL('../../', import.meta.url);
const size = (url) =>
  stat(new URL(`public${url}`, root)).then(
    (file) => file.size,
    () => Infinity,
  );
export default {
  title: '빈 화면과 장르 그림이 우리 작품에서 나오고 가볍다',
  input: '빈 화면 그림, 장르 얼굴, 모든 화면에 뜨는 로고 글자 파일을 확인한다.',
  expected: '파일이 모두 있고 가벼우며, 장르 얼굴은 그 태그가 실제로 달린 우리 작품의 캐릭터다.',
  criteria: {
    statesLight: '빈 화면 그림이 모두 있고 한 장이 60KB 이하인가?',
    genresHonest: '장르 얼굴의 작품에 그 태그가 실제로 달려 있는가?',
    genresLight: '장르 얼굴이 모두 있고 한 장이 12KB 이하인가?',
    wordmarkLight: '사이드바·푸터·로그인의 로고 글자 파일이 30KB 이하인가?',
    noBorrowedLogos:
      '글꼴 말고는 남의 것으로 적힌 파일이 없고, 지갑 화면이 코인을 글자로 표시하며, 제휴하지 않은 거래소 이름이 화면 코드에 없는가?',
  },
  async run() {
    const states = await Promise.all(Object.values(stateArt).map(size));
    const genres = await Promise.all(
      Object.keys(genreArt).map(async (tag) => ({
        size: await size(genreArtUrl(tag)),
        tagged: JSON.parse(
          await readFile(
            new URL(`seed/works/${genreArt[tag].split('/')[0]}/work.json`, root),
            'utf8',
          ),
        ).tags.includes(tag),
      })),
    );
    const sources = await Promise.all(
      [
        'features/discover/ReaderLayout.tsx',
        'ui/SiteFooter.tsx',
        'features/auth/LoginCard.tsx',
      ].map((path) => readFile(new URL(`src/${path}`, root), 'utf8')),
    );
    const wordmarks = await Promise.all(
      sources.map((text) => size(text.match(/\/brand\/iruka-wordmark[^"]*/)?.[0])),
    );
    const [notOurs] = (await readFile(new URL('CONTENT-LICENSE.md', root), 'utf8'))
        .split(/^## Not ours$/m)[1]
        .split(/^## /m),
      screens = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', 'src'], {
        cwd: root,
        encoding: 'utf8',
      })
        .split('\0')
        .filter((name) => /\.tsx?$/.test(name)),
      code = await Promise.all(
        screens.map((name) => readFile(new URL(name, root), 'utf8').catch(() => '')),
      ),
      mark = code[screens.indexOf('src/features/discover/account/AccountAssetMark.tsx')];
    return {
      noBorrowedLogos:
        [...notOurs.matchAll(/^- `([^`]+)`/gm)].every(([, path]) => path === 'public/fonts/') &&
        !/<img|\/assets\//.test(mark) &&
        !code.some((text) => /upbit|업비트|bithumb|빗썸|coinone|코인원|binance\.com/i.test(text)),
      statesLight: states.every((bytes) => bytes <= 60_000),
      genresHonest: genres.length >= 20 && genres.every((item) => item.tagged),
      genresLight: genres.every((item) => item.size <= 12_000),
      wordmarkLight: wordmarks.every((bytes) => bytes <= 30_000),
    };
  },
};
