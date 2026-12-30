import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { hasStories, storiesRoot } from '../../scripts/seed/stories.ts';
import { makeStandIn } from '../../scripts/seed/standIn.ts';
const root = new URL('../../', import.meta.url),
  run = promisify(execFile);
const json = async (url) => JSON.parse(await readFile(url, 'utf8'));
const strings = (value) =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(strings)
      : [];
const length = 28;
const squeeze = (text) => text.replace(/\\n|[\s"'`*\\]/g, '');
/** Every run of 28 letters, spaces and quotes aside. */
const pieces = (text) => {
  const plain = squeeze(text);
  return Array.from({ length: Math.max(0, plain.length - length + 1) }, (_, at) =>
    plain.slice(at, at + length),
  );
};
/** Runs one of the scripts that write to the live database, without the private manuscripts and with a database that does not exist. */
const refuses = async (script, ...args) => {
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    SEED_DATABASE_URL: 'postgres://nowhere.invalid/none',
  };
  try {
    await run(process.execPath, ['--experimental-strip-types', script, ...args], {
      cwd: root,
      env,
    });
    return false;
  } catch (error) {
    return error.stderr.includes('IRUKA_STORIES');
  }
};
export default {
  title: '공개 저장소에는 대역 원고만 있고, 작가의 프롬프트와 결말은 비공개 저장소에만 있다',
  input:
    'seed/works의 원고 28편, 저장소에 올라간 모든 글 파일, 운영 DB에 원고를 넣는 명령 두 개를 본다.',
  expected:
    '비공개 설정은 모두 대역 문구다. 실제 원고의 문장은 어느 파일에도 없다. 대역 원고로는 운영 DB에 쓰는 명령이 시작하지 않는다.',
  criteria: {
    onlyStandIns: '원고 28편의 비공개 설정이 모두 대역을 만드는 규칙의 결과와 정확히 같은가?',
    nothingBesides: '작품 폴더에 원고, 화면 정보, 그림 목록 말고 다른 파일이 0개인가?',
    neverPublished: '운영 DB에 쓰는 명령 두 개가 실제 원고 없이는 거절하는가?',
    upToDate: '대역 원고가 지금의 실제 원고에서 만든 것과 같은가?',
    quotedNowhere: '실제 원고의 비공개 글 28자 이상(공백 빼고)을 그대로 옮긴 파일이 0개인가?',
  },
  needsStories: ['upToDate', 'quotedNowhere'],
  async run() {
    const works = new URL('seed/works/', root),
      slugs = await readdir(works),
      publics = await Promise.all(slugs.map((slug) => json(new URL(`${slug}/work.json`, works)))),
      files = await Promise.all(slugs.map((slug) => readdir(new URL(`${slug}/`, works))));
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const answers = {
      onlyStandIns: slugs.length === 28 && publics.every((work) => same(work, makeStandIn(work))),
      nothingBesides: files.every(
        (names) => names.sort().join() === 'assets.csv,presentation.json,work.json',
      ),
      neverPublished:
        (await refuses('scripts/seed/seed-production.ts', '--production')) &&
        (await refuses('scripts/seed/update-works.ts', '--production', 'main', 'moonless-palace')),
    };
    if (!hasStories) return answers;
    const real = await Promise.all(
        slugs.map((slug) => json(new URL(`${slug}/work.json`, storiesRoot))),
      ),
      hidden = new Set(real.flatMap((work) => strings(work.privateConfig).flatMap(pieces)));
    // Authors repeat public lines in their notes; what the site shows is not a secret.
    for (const work of publics)
      for (const text of strings(work)) for (const piece of pieces(text)) hidden.delete(piece);
    const { stdout } = await run('git', ['ls-files', '-co', '--exclude-standard'], {
        cwd: root,
        maxBuffer: 1e8,
      }),
      quoted = [];
    for (const path of stdout
      .split('\n')
      .filter((name) => /\.(md|mjs|js|ts|tsx|css|html|json|csv|txt|yml|sol|svg)$/.test(name))) {
      const text = await readFile(new URL(path, root), 'utf8').catch(() => '');
      const found = pieces(text).find((piece) => hidden.has(piece));
      if (found) quoted.push(`${path}: ${found}`);
    }
    if (quoted.length) console.log('      옮겨 적은 파일:', quoted);
    return {
      ...answers,
      upToDate: real.every((work, at) => same(makeStandIn(work), publics[at])),
      quotedNowhere: hidden.size > 0 && !quoted.length,
    };
  },
};
