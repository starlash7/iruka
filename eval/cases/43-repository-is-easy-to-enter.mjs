import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { posix } from 'node:path';
import { measure } from '../live/measure.mjs';

const root = new URL('../../', import.meta.url),
  read = (path) => readFile(new URL(path, root), 'utf8');
/** What a visitor should find at the top and in docs/. Finished plans and old handoffs live in docs/archive. */
const folders = [
  '.claude',
  '.github',
  'api',
  'contracts',
  'docs',
  'eval',
  'migrations',
  'public',
  'scripts',
  'seed',
  'server',
  'src',
  'supabase',
  'tests',
];
const documents = [
  'ARCHITECTURE.ko.md',
  'ARCHITECTURE.md',
  'CURRENT_SCOPE.md',
  'DEPLOYMENT.md',
  'FEATURE_MAP.md',
  'LOCAL_SETUP.md',
  'archive',
  'assets',
  'decisions',
  'gitbook',
];
export default {
  title: '저장소에 처음 온 사람이 지금 문서만 보고, 잰 숫자만 읽는다',
  input: '저장소의 맨 위 폴더, docs 폴더, 모든 문서의 링크, 두 README와 아키텍처 문서의 측정값',
  expected:
    '끝난 계획과 옛 인수인계는 docs/archive 한곳에 있고, 끊긴 링크가 없으며, 문서의 속도·비용·채점 숫자가 마지막 유료 측정 결과와 같다.',
  criteria: {
    topIsShort: '맨 위에 정해 둔 폴더만 있는가?',
    docsAreCurrent: 'docs 바로 아래에 지금 쓰는 문서와 보관함만 있는가?',
    linksWork: '모든 .md 문서의 저장소 안 링크가 실제 파일로 이어지는가?',
    showsItsChecks: '두 README가 실제로 있는 CI 워크플로의 배지를 보여 주는가?',
    countsItsCases: '두 README의 동작 케이스 수가 실제 케이스 파일 수와 같은가?',
    numbersAreMeasured:
      '두 README와 두 아키텍처 문서의 응답 시간과 비용, 두 아키텍처 문서의 채점 결과가 eval/live/latest.json과 같은가?',
    comparisonIsMeasured:
      '레이어 비교표가 진 항목까지 eval/live/compare.json과 같고, 그 값이 지금 저장소에 있는 기준(comparePlan.mjs)으로 잰 것인가?',
    engineMatchesItsPicture:
      '이야기 엔진이 그림과 같은 세 단계 파일로 나뉘고, 대화 한 번이 이해, 연출, 검사 순서로 부르며, 두 아키텍처 문서가 세 파일로 이어지는가?',
    startsWithTheIdea:
      '두 README가 첫 소제목 전에 모델은 장면을 쓰고 서버는 이야기를 이끈다고 말하는가?',
    formatIsChecked: '코드 서식을 CI가 확인하는가?',
    deployWaitsForAll:
      'Vercel이 배포 전에 기다리는 검사 `node`가 나머지 검사를 모두 기다리고, 하나라도 통과하지 못하면 실패하는가?',
    storiesAreNotFree:
      '코드는 MIT이고, 작품 원고와 모든 그림은 CONTENT-LICENSE.md가 적은 권리 보유 경로 안에 있으며, LICENSE와 두 README가 그 문서로 이어지는가? 남의 글꼴과 상표는 빠지는가?',
    recordsAreOurs: '결정 기록의 목록과 파일 이름이 다른 서비스 이름을 내세우지 않는가?',
    costIsComputed:
      '두 답변에 입력 20,000, 출력 2,000이면 1,000번에 1.5달러, 응답 시간의 가운데 값은 2초로 계산하는가?',
  },
  async run() {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 1e8,
    })
      .split('\0')
      .filter(Boolean);
    const texts = new Map(
        await Promise.all(
          files
            .filter((name) => name.endsWith('.md'))
            .map(async (name) => [name, await read(name).catch(() => null)]),
        ),
      ),
      present = new Set(files.filter((name) => texts.get(name) !== null));
    const known = (path) =>
        present.has(path) ||
        [...present].some((name) => name.startsWith(`${path.replace(/\/$/, '')}/`)),
      broken = [];
    for (const [name, text] of texts)
      for (const [, first, second] of (text ?? '').matchAll(
        /\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g,
      )) {
        const link = (first ?? second).split('#')[0];
        if (!link || /^([a-z]+:|\/)/i.test(link)) continue;
        if (!known(posix.normalize(posix.join(posix.dirname(name), decodeURI(link)))))
          broken.push(`${name}: ${link}`);
      }
    if (process.env.EVAL_DETAIL) console.log('broken', broken.join('\n  '));
    const latest = JSON.parse(await read('eval/live/latest.json').catch(() => 'null')),
      cases = (await readdir(new URL('eval/cases/', root))).filter((name) =>
        name.endsWith('.mjs'),
      ).length;
    const compared = JSON.parse(await read('eval/live/compare.json')),
      planned = createHash('sha256')
        .update(await read('eval/live/comparePlan.mjs'))
        .digest('hex')
        .slice(0, 12);
    const readmes = ['README.md', 'README.ko.md'].map((name) => texts.get(name) ?? ''),
      measured = [
        ...readmes,
        ...['docs/ARCHITECTURE.md', 'docs/ARCHITECTURE.ko.md'].map((name) => texts.get(name) ?? ''),
      ];
    const says = (text, number, unit) =>
      new RegExp(`(?<![\\d.])${String(number).replace('.', '\\.')} ?${unit}`).test(text);
    const sample = measure({
      date: '',
      writer: 'claude-haiku-5-5',
      grader: '',
      turns: [
        { firstMs: 1000, doneMs: 2000 },
        { firstMs: 3000, doneMs: 4000 },
      ],
      used: { 'claude-haiku-5-5': { calls: 2, input: 20000, output: 2000 } },
      yes: 1,
      questions: 1,
    });
    const stages = ['understand', 'direct', 'check'],
      engine = stages.map((name) => `server/chat/engine/${name}.ts`),
      turn = await read('server/chat/index.ts'),
      calls = stages.map((name) => turn.search(new RegExp(`= (?:await )?${name}\\(`)));
    const { scripts } = JSON.parse(await read('package.json')),
      workflow = await read('.github/workflows/verify.yml'),
      jobs = workflow.split(/^jobs:\n/m)[1].split(/^ {2}(?=[\w-]+:$)/m),
      gate = jobs.find((job) => job.startsWith('node:')) ?? '',
      waitedFor = jobs
        .map((job) => job.match(/^([\w-]+):\n/)?.[1])
        .filter((name) => name && name !== 'node'),
      rivals = /crack|크랙|wrtn|riru|제타|bubblechat|babechat|edenchat/i;
    // Paths in the first list are ours and reserved; those in the second belong to others.
    const license = await read('LICENSE'),
      [reserved = [], others = []] = (texts.get('CONTENT-LICENSE.md') ?? '')
        .split(/^## /m)
        .slice(1, 3)
        .map((part) => [...part.matchAll(/^- `([^`]+)`/gm)].map(([, path]) => path)),
      inside = (paths, name) =>
        paths.some((path) => (path.endsWith('/') ? name.startsWith(path) : name === path)),
      content = files.filter(
        (name) =>
          name.startsWith('seed/') ||
          /\.(?:webp|png|jpe?g|gif|avif|ico|svg|mp[34]|webm|ogg|wav|m4a|woff2?|ttf|otf|pdf)$/i.test(
            name,
          ),
      );
    return {
      storiesAreNotFree:
        content.length > 0 &&
        content.every((name) => inside(reserved, name) || inside(others, name)) &&
        [...reserved, ...others].every((path) => files.some((name) => inside([path], name))) &&
        content
          .filter((name) => name.startsWith('public/fonts/'))
          .every((name) => inside(others, name) && !inside(reserved, name)) &&
        /MIT License[\s\S]*Permission is hereby granted, free of charge/.test(license) &&
        [license, ...readmes].every((text) => text.includes('CONTENT-LICENSE.md')),
      engineMatchesItsPicture:
        engine.every((name) => files.includes(name)) &&
        calls.every((at, index) => at > (calls[index - 1] ?? 0)) &&
        measured.slice(2).every((text) => engine.every((name) => text.includes(`](../${name})`))),
      startsWithTheIdea: [
        /model writes the scene\. The server runs the story/,
        /장면은 모델이 쓰고, 이야기는 서버가 이끕니다/,
      ].every((idea, index) => idea.test(readmes[index].split(/^## /m)[0])),
      formatIsChecked:
        /prettier --check/.test(scripts['format:check'] ?? '') &&
        workflow.includes('npm run format:check'),
      // A gate whose need failed is skipped unless it always runs, and a skipped check does not stop a deploy.
      deployWaitsForAll:
        waitedFor.length > 1 &&
        /^ {4}if: always\(\)$/m.test(gate) &&
        gate.includes(`needs: [${waitedFor.join(', ')}]`) &&
        waitedFor.every((name) => gate.includes(`needs.${name}.result != 'success'`)) &&
        gate.includes('run: exit 1'),
      recordsAreOurs:
        !rivals.test(texts.get('docs/decisions/README.md') ?? 'crack') &&
        [...present].every((name) => !name.startsWith('docs/decisions/') || !rivals.test(name)),
      topIsShort: [...present]
        .filter((name) => name.includes('/'))
        .every((name) => folders.includes(name.split('/')[0])),
      docsAreCurrent: [...present]
        .filter((name) => name.startsWith('docs/'))
        .every((name) => documents.includes(name.split('/')[1])),
      linksWork: broken.length === 0,
      showsItsChecks:
        files.includes('.github/workflows/verify.yml') &&
        readmes.every((text) => text.includes('actions/workflows/verify.yml/badge.svg')),
      countsItsCases: readmes.every((text) => says(text, cases, '(?:cases|개)')),
      numbersAreMeasured:
        !!latest &&
        measured.every(
          (text) =>
            says(text, latest.firstWordsSeconds.middle, '(?:seconds|초)') &&
            says(text, latest.firstWordsSeconds.slowest, '(?:seconds|초)') &&
            text.includes(`$${latest.dollarsPer1000Replies}`) &&
            text.includes(latest.date),
        ) &&
        // The READMEs show the comparison instead of the grader's count of this small run.
        measured.slice(2).every((text) => text.includes(`${latest.yes}/${latest.questions}`)),
      comparisonIsMeasured:
        compared.plan === planned &&
        measured.every((text, index) => {
          const lines = text.split('\n').map((line) => line.replaceAll('**', '')),
            short = ['finished', 'rightEnding', 'remembers', 'contradicts', 'repeats'];
          return (index < 2 ? short : Object.keys(compared.measures)).every((id) => {
            const { layer, plain, range } = compared.measures[id],
              row = lines.find((line) => line.includes(`| ${layer}% | ${plain}% |`));
            return row && (index < 2 || range.every((value) => row.includes(String(value))));
          });
        }) &&
        measured
          .slice(2)
          .every((text) =>
            Object.values(compared.dollarsPer1000Replies).every((cost) =>
              text.includes(`$${cost}`),
            ),
          ),
      costIsComputed: sample.dollarsPer1000Replies === 1.5 && sample.firstWordsSeconds.middle === 2,
    };
  },
};
