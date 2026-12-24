import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url),
  read = (path) => readFile(new URL(path, root), 'utf8');
// Written apart so this file does not find itself. The Korean word for the first one also ends ordinary words like "이야기와".
const retired = new RegExp(['gi' + 'wa', 'mon' + 'ad', '모나' + '드'].join('|'), 'i');
// The first one is what visitors land on; each links to the other at the top.
const editions = [
  {
    file: 'README.md',
    other: 'README.ko.md',
    language: 'en',
    ending: /ending/i,
    order: ['Features', 'Tech stack', 'Getting started', 'Documentation', 'License'],
  },
  {
    file: 'README.ko.md',
    other: 'README.md',
    language: 'ko',
    ending: /결말/,
    order: ['기능', '기술 스택', '시작하기', '문서', '라이선스'],
  },
];
const outline = (text) => [...text.matchAll(/^(##+) (.+)$/gm)];
export default {
  title: '저장소와 화면이 지금의 이루카만 소개한다',
  input:
    '저장소의 모든 글 파일과 파일 이름, 영어와 한국어 README, 예전 네트워크가 붙은 주소로 연 작품 링크',
  expected: '떠난 네트워크의 흔적이 없고, README는 체인이 아니라 결말이 있는 이야기부터 설명한다.',
  criteria: {
    noRetiredNames: '글 파일 어디에도 떠난 두 네트워크의 이름이 없는가?',
    noRetiredFiles: '파일 이름에도 없는가?',
    noOldProduct: '지운 카드 뽑기 제품의 문서 폴더가 없고, 그곳을 가리키는 글도 없는가?',
    readsInTwoLanguages:
      'README가 영어와 한국어로 있고, 맨 위에서 서로 오갈 수 있으며, 목차가 같고, 영어판에 한글이 남지 않았는가?',
    leadsWithEndings: 'README의 첫 제목 아래에서 결말이 있는 이야기를 먼저 말하는가?',
    readsLikeAProject:
      'README가 기능, 기술 스택, 시작하기, 문서, 라이선스 순서이고 남과 견주는 제목이 없는가?',
    chainStaysOut: 'README가 체인, 토큰, 지원 프로그램 이름을 내세우지 않는가?',
    picturesTellTheStory:
      'README가 자동 도식 대신 이야기 구조, 전체 구성, 처리 과정, 기억, 품질 확인, 스튜디오를 직접 만든 그림으로 보여 주고, 그림마다 설명이 있는가?',
    architectureIsDrawn:
      '아키텍처 문서가 영어와 한국어 모두 같은 그림 일곱 장으로 설명하고, 그림마다 설명이 있으며, 그리는 코드가 저장소에 있는가?',
    picturesExist: 'README의 그림과 문서 링크가 모두 실제 파일인가?',
  },
  async run() {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 1e8,
    })
      .split('\0')
      .filter(Boolean);
    // Pictures and drawings carry encoded data that can spell anything.
    const gone = 'archive/' + 'tcg';
    let pointing = false;
    const named = await Promise.all(
      files
        .filter(
          (name) =>
            /\.(md|mdx|txt|ts|tsx|mjs|js|css|html|json|sql|sol|toml|yml|yaml|tsv|example)$/.test(
              name,
            ) && name !== 'package-lock.json',
        )
        .map(async (name) => {
          const text = await read(name).catch(() => '');
          if (text.includes(gone)) pointing = true;
          return retired.test(text) ? name : '';
        }),
    );
    const left = named.filter(Boolean),
      readmes = await Promise.all(
        editions.map(async (item) => ({ ...item, text: await read(item.file).catch(() => '') })),
      ),
      every = (check) => readmes.every(check);
    if (process.env.EVAL_DETAIL) console.log('left', left.join('\n  '));
    const links = readmes.map(({ text }) =>
      [...text.matchAll(/(?:\]\(|(?:src|href)=")([^)"#]+)/g)]
        .map((item) => item[1])
        .filter((link) => !/^https?:/.test(link)),
    );
    return {
      noRetiredNames: left.length === 0,
      noRetiredFiles: files.every((name) => !retired.test(name)),
      noOldProduct: !pointing && !files.some((name) => name.includes(gone)),
      readsInTwoLanguages:
        every(({ text, other }) => text.slice(0, 900).includes(`href="${other}"`)) &&
        new Set(
          readmes.map(({ text }) =>
            outline(text)
              .map((item) => item[1])
              .join(),
          ),
        ).size === 1 &&
        !/[가-힣]/.test(readmes[0].text.replaceAll('한국어', '')),
      leadsWithEndings: every(({ text, ending }) => ending.test(text.slice(0, 1100))),
      readsLikeAProject: every(({ text, order }) => {
        const titles = outline(text)
          .filter((item) => item[1] === '##')
          .map((item) => item[2]);
        return (
          JSON.stringify(titles.filter((title) => order.includes(title))) ===
            JSON.stringify(order) &&
          !titles.some((title) => /다른 점|차별|비교|differen|compar|why iruka/i.test(title))
        );
      }),
      chainStaysOut: every(
        ({ text }) =>
          !/bnb|flap|binance|yzi|테스트넷|블록체인|토큰|testnet|blockchain|token/i.test(text),
      ),
      picturesTellTheStory: every(
        ({ text, language }) =>
          !text.includes('```mermaid') &&
          ['screens', 'story', 'system', 'engine', 'memory', 'quality', 'studio'].every((name) =>
            new RegExp(`readme-${name}-${language}\\.webp" alt="[^"]{10,}"`).test(text),
          ),
      ),
      architectureIsDrawn:
        files.includes('scripts/docs/diagrams.mjs') &&
        (
          await Promise.all(
            [
              ['docs/ARCHITECTURE.md', 'en'],
              ['docs/ARCHITECTURE.ko.md', 'ko'],
            ].map(async ([file, language]) => {
              const text = await read(file);
              return [
                'readme-system',
                'readme-engine',
                'architecture-context',
                'architecture-turn',
                'readme-memory',
                'architecture-data',
                'readme-quality',
              ].every(
                (name) =>
                  files.includes(`docs/assets/${name}-${language}.webp`) &&
                  new RegExp(`assets/${name}-${language}\\.webp" alt="[^"]{10,}"`).test(text),
              );
            }),
          )
        ).every(Boolean),
      picturesExist: links.every(
        (list) =>
          list.length > 0 &&
          list.every((link) => files.includes(decodeURI(link).replace(/^\.\//, ''))),
      ),
    };
  },
};
