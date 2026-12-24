import ts from 'typescript';
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import {
  fromApi,
  language,
  pickLanguage,
  setLanguage,
  t,
  tagLabel,
} from '../../src/shared/language.ts';
import { english } from '../../src/shared/english.ts';
import {
  buildHomeShelves,
  getUsefulTags,
  pickBannerWorks,
} from '../../src/features/discover/buildHomeShelves.ts';

const root = new URL('../../', import.meta.url),
  read = (path) => readFile(new URL(path, root), 'utf8'),
  hangul = /[가-힣]/;
const tracked = (...paths) =>
  execFileSync('git', ['ls-files', '-co', '--exclude-standard', ...paths], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((file) => /\.tsx?$/.test(file));
/** Text nobody reads on screen: sample data for development, picture lookups by tag, the dictionaries, and words the AI model reads. */
const notShown = /__fixtures__|discover\/preview\.tsx|ui\/genreArt|shared\/english/;
const forTheModel =
  /stylePresets|styleComparison|engine\/replyDirection|suggestions|localPolicy|server\/media\/index/;
/** Every piece of Korean in the code, with the t(...) phrases apart. Comments are not code, so they do not count. */
async function phrases(files) {
  const used = new Set(),
    raw = [];
  for (const file of files) {
    const source = ts.createSourceFile(file, await read(file), ts.ScriptTarget.Latest, true);
    (function visit(node) {
      if (
        ts.isCallExpression(node) &&
        node.expression.getText() === 't' &&
        ts.isStringLiteralLike(node.arguments[0])
      ) {
        used.add(node.arguments[0].text);
        node.arguments.slice(1).forEach(visit);
        return;
      }
      if (
        ts.isTemplateExpression(node) &&
        [node.head, ...node.templateSpans.map((span) => span.literal)].some((part) =>
          hangul.test(part.text),
        )
      ) {
        raw.push({
          file,
          text: node.head.text + node.templateSpans.map((span) => `7${span.literal.text}`).join(''),
        });
        node.templateSpans.forEach((span) => visit(span.expression));
        return;
      }
      if ((ts.isStringLiteralLike(node) || ts.isJsxText(node)) && hangul.test(node.text)) {
        raw.push({ file, text: node.text });
        return;
      }
      ts.forEachChild(node, visit);
    })(source);
  }
  return { used, raw };
}
const slots = (text) =>
  [...new Set([...text.matchAll(/\{(\w+)/g)].map((item) => item[1]))].sort().join();
export default {
  title: '한국어를 모르는 사람도 앱 화면을 영어로 쓴다',
  input:
    '화면 코드의 모든 문구와 서버가 보내는 모든 문장, 영어 브라우저와 한국어 브라우저, 영어로 연 홈',
  expected:
    '화면에 뜨는 한국어는 모두 영어 짝이 있고, 브라우저 언어나 직접 고른 언어대로 열린다. 한국어 화면은 그대로다.',
  criteria: {
    nothingLeftOut: '화면 코드에 번역을 거치지 않는 한국어가 없는가?',
    englishIsEnglish: '영어 문구에 한글이 없고, 들어갈 값이 한국어 문구와 같은가?',
    noUnusedPhrases: '아무 화면도 쓰지 않는 번역이 없는가?',
    serverSpeaksEnglish: '서버가 보내는 오류와 알림도 모두 영어로 바뀌는가?',
    unknownIsNotKorean: '처음 보는 서버 문장은 한국어 대신 준비한 영어 안내로 바뀌는가?',
    tagsHaveNames: '우리 작품의 태그가 모두 영어 이름을 갖고, 링크에 쓰는 태그 값은 그대로인가?',
    opensInReadersLanguage:
      '한국어 브라우저와 검색 로봇은 한국어, 그 밖의 브라우저는 영어로 열리고, 직접 고른 언어가 먼저인가?',
    englishStoriesFirst: '영어 홈은 영어 작품을 맨 앞에 보여 주고, 한국어 홈에는 그 줄이 없는가?',
    genresNotRepeated:
      '홈의 장르 버튼에 영어판의 태그(Choices, English)가 섞이지 않고, 영어로 열어도 같은 이름이 두 번 나오지 않는가?',
    koreanUnchanged: '한국어로 열면 문구가 원문 그대로이고 값만 채워지는가?',
    countsReadRight: '영어 문구가 하나와 여럿을 구분하는가?',
  },
  async run(world) {
    const screens = await phrases(tracked('src').filter((file) => !notShown.test(file))),
      server = await phrases(tracked('server', 'api').filter((file) => !forTheModel.test(file)));
    // The server compares or stores the first and last; the language button is named in its own language.
    const staysKorean = [
        ['readerApi.ts', '탈퇴'],
        ['LanguageSwitch.tsx', '한국어'],
        ['displayName.ts', 'Iruka 사용자'],
      ],
      left = screens.raw.filter(
        (item) =>
          !staysKorean.some(([file, text]) => item.file.endsWith(file) && item.text === text),
      ),
      unused = Object.keys(english).filter((key) => !screens.used.has(key));
    const works = await world.reader('case-39').api.listWorks(),
      slugs = await readdir(new URL('seed/works/', root));
    const tags = [
      ...new Set(
        (
          await Promise.all(
            slugs.map(async (slug) => JSON.parse(await read(`seed/works/${slug}/work.json`)).tags),
          )
        ).flat(),
      ),
    ];
    const korean = {
      shelves: buildHomeShelves({ works, only: [], ranking: [] }),
      phrase: t('{value}분 전', { value: 5 }),
      error: fromApi('작품을 찾을 수 없어요.'),
    };
    let answers;
    await setLanguage('en');
    try {
      const stuck = server.raw.filter(({ text }) => text !== '탈퇴' && hangul.test(fromApi(text)));
      if (process.env.EVAL_DETAIL) console.log({ left, unused, stuck });
      const shelves = buildHomeShelves({ works, only: works.slice(0, 3), ranking: [] });
      answers = {
        nothingLeftOut: screens.used.size > 500 && left.length === 0,
        englishIsEnglish: Object.entries(english).every(
          ([key, text]) => !hangul.test(text) && slots(key) === slots(text),
        ),
        noUnusedPhrases: unused.length === 0,
        serverSpeaksEnglish:
          server.raw.length > 100 &&
          stuck.length === 0 &&
          fromApi('작품 이름 입력을 확인해 주세요.') === 'Check this field: story title.' &&
          fromApi('누군가 「달 없는 궁」을 찜했어요.') === 'Someone saved “달 없는 궁”.',
        unknownIsNotKorean:
          fromApi('처음 보는 문장이에요.', 'Something went wrong.') === 'Something went wrong.',
        tagsHaveNames:
          tags.every((tag) => !hangul.test(tagLabel(tag))) &&
          shelves
            .filter((shelf) => shelf.tag)
            .every(
              (shelf) =>
                hangul.test(shelf.tag) &&
                shelf.moreHref === `/tags/${encodeURIComponent(shelf.tag)}` &&
                !hangul.test(shelf.title),
            ),
        opensInReadersLanguage: [
          [{ browser: ['ko-KR', 'en-US'] }, 'ko'],
          [{ browser: ['en-US', 'ko'] }, 'ko'],
          [{ browser: ['en-US'] }, 'en'],
          [{ browser: ['ja'] }, 'en'],
          [{ browser: ['en-US'], agent: 'Mozilla/5.0 (compatible; Googlebot/2.1)' }, 'ko'],
          [{ browser: ['en-US'], chosen: 'ko' }, 'ko'],
          [{ browser: ['ko'], chosen: 'en' }, 'en'],
        ].every(([input, expected]) => pickLanguage(input) === expected),
        englishStoriesFirst:
          shelves[0].id === 'english' &&
          shelves[0].works.every((work) => work.tags.includes('English')) &&
          pickBannerWorks(works)[0].tags.includes('English') &&
          !korean.shelves.some((shelf) => shelf.id === 'english'),
        genresNotRepeated: (() => {
          const genres = getUsefulTags(works).map(({ tag }) => tag),
            names = genres.map(tagLabel);
          return (
            genres.length > 5 &&
            genres.every((tag) => hangul.test(tag) || tag === 'SF') &&
            new Set(names).size === names.length
          );
        })(),
        koreanUnchanged: korean.phrase === '5분 전' && korean.error === '작품을 찾을 수 없어요.',
        countsReadRight:
          t('등장인물 {length}명', { length: 1 }) === '1 character' &&
          t('등장인물 {length}명', { length: 2 }) === '2 characters',
      };
    } finally {
      await setLanguage('ko');
    }
    return { ...answers, koreanUnchanged: answers.koreanUnchanged && language() === 'ko' };
  },
};
