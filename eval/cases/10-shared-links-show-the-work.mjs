import { readFile } from 'node:fs/promises';
import middleware from '../../middleware.ts';
import { english } from '../../src/shared/english.ts';
/** Width and height from a JPEG's own frame header. */
function jpegSize(file) {
  for (let at = 2; at + 9 < file.length; at += 2 + file.readUInt16BE(at + 2))
    if ([0xc0, 0xc1, 0xc2].includes(file[at + 1]))
      return `${file.readUInt16BE(at + 7)}x${file.readUInt16BE(at + 5)}`;
  return '';
}
const site = 'https://playiruka.space';
export default {
  title: '작품 링크를 공유하면 그 작품의 제목과 그림이 나오고, 사이트맵에 모든 공개 작품이 있다',
  input:
    '메신저와 검색엔진처럼 화면 코드를 실행하지 않고 작품 주소와 사이트맵을 연다. 작품 하나는 소개에 HTML 태그를 넣고 하나는 비공개로 돌린다. API가 멈춘 때도 연다.',
  expected:
    '작품마다 제목·소개·대표 그림·주소가 다르고, 비공개 작품은 어디에도 없으며, API가 멈춰도 화면은 열린다.',
  criteria: {
    homeNamesIruka:
      '첫 화면 링크의 미리보기가 1200×630에 300KB 이하인 우리 그림이고, 홈의 소개와 같은 말을 한국어와 영어로 하는가?',
    everyWorkHasOwnPreview: '공개 작품 27개 모두 제목, 소개, 대표 그림, 주소가 그 작품의 것인가?',
    onlyOneOfEachTag: '제목·og:title·og:image·canonical이 각각 하나뿐인가?',
    imagesExist: '미리보기 그림 주소가 모두 실제 파일을 가리키는가?',
    htmlEscaped: '작품 소개에 넣은 태그가 실행되는 태그로 들어가지 않는가?',
    secretsAbsent: '미리보기 HTML에 비공개 프롬프트와 결말 글이 없는가?',
    trailingSlashWorks: '주소 끝에 /가 붙어도 같은 미리보기인가?',
    hiddenWorkIsMissing: '비공개 작품과 없는 작품은 404이고 제목이 새지 않으며 검색에서 빠지는가?',
    sitemapComplete: '사이트맵에 공개 작품 27개가 모두 있고 비공개 작품이 없는가?',
    pageSurvivesApiFailure: 'API가 멈춰도 작품 주소가 기본 화면을 200으로 돌려주는가?',
    sitemapFailsLoudly: 'API가 멈추면 사이트맵이 빈 목록이 아니라 503인가?',
  },
  async run(world) {
    const shell = await readFile(new URL('../../index.html', import.meta.url), 'utf8'),
      api = globalThis.fetch,
      env = { ...process.env };
    const [hidden, tagged] = ['cafe-moonlight', 'royal-chef'],
      attack = '"><script>alert(1)</script> $& 요리';
    const publicWorks = world.works.filter((work) => work.slug !== hidden);
    let apiDown = false;
    process.env.API_ORIGIN = 'http://eval.local';
    process.env.API_PROXY_SECRET = 'eval';
    globalThis.fetch = async (input, init) => {
      if (new URL(String(input)).pathname === '/index.html')
        return new Response(shell, {
          headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'index, follow' },
        });
      if (apiDown) throw new Error('api down');
      return api(input, init);
    };
    const {
      rows: [before],
    } = await world.db.query('SELECT description FROM works WHERE id=$1', [world.workId(tagged)]);
    try {
      await world.db.query("UPDATE works SET visibility='private' WHERE id=$1", [
        world.workId(hidden),
      ]);
      await world.db.query('UPDATE works SET description=$2 WHERE id=$1', [
        world.workId(tagged),
        attack,
      ]);
      const open = async (path) => {
        const response = await middleware(new Request(site + path));
        return {
          status: response.status,
          robots: response.headers.get('x-robots-tag'),
          html: await response.text(),
        };
      };
      const count = (html, pattern) => html.match(pattern)?.length ?? 0,
        meta = (html, name) =>
          new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1];
      const pages = await Promise.all(
        publicWorks.map(async (work) => ({
          work,
          seed: JSON.parse(
            await readFile(
              new URL(`../../seed/works/${work.slug}/work.json`, import.meta.url),
              'utf8',
            ),
          ),
          ...(await open(`/works/${work.id}`)),
        })),
      );
      const images = await Promise.all(
        pages.map(async (page) => {
          const url = meta(page.html, 'og:image') ?? '';
          return (
            url.startsWith(`${site}/stories/${page.work.slug}/`) &&
            (await readFile(new URL(`../../public${url.slice(site.length)}`, import.meta.url)).then(
              () => true,
              () => false,
            ))
          );
        }),
      );
      const attacked = pages.find((page) => page.work.slug === tagged).html;
      const missing = [
        await open(`/works/${world.workId(hidden)}`),
        await open('/works/00000000-0000-4000-8000-000000000000'),
        await open('/works/not-an-id'),
      ];
      const slashed = await open(`/works/${pages[0].work.id}/`);
      const sitemap = await open('/sitemap.xml'),
        listed = [...sitemap.html.matchAll(/<loc>[^<]*\/works\/([^<]+)<\/loc>/g)]
          .map((match) => match[1])
          .sort();
      apiDown = true;
      const offline = await open(`/works/${publicWorks[0].id}`),
        offlineMap = await open('/sitemap.xml');
      const share = meta(shell, 'og:image') ?? '',
        picture = await readFile(
          new URL(`../../public${share.slice(site.length)}`, import.meta.url),
        ).catch(() => Buffer.alloc(0)),
        intro = '내 선택으로 결말까지 가는 이야기';
      return {
        homeNamesIruka:
          share.startsWith(`${site}/brand/`) &&
          jpegSize(picture) === '1200x630' &&
          picture.length < 300_000 &&
          meta(shell, 'og:title') === `Iruka · ${intro}` &&
          !!english[intro] &&
          meta(shell, 'og:description').includes('AI 캐릭터') &&
          meta(shell, 'og:description').includes('AI characters') &&
          meta(shell, 'og:description') === meta(shell, 'description'),
        everyWorkHasOwnPreview:
          pages.length === 27 &&
          pages.every(
            ({ work, seed, html, status }) =>
              status === 200 &&
              html.includes(`<title>${seed.title} | Iruka</title>`) &&
              meta(html, 'og:title') === seed.title &&
              meta(html, 'og:url') === `${site}/works/${work.id}` &&
              html.includes(`rel="canonical" href="${site}/works/${work.id}"`) &&
              (work.slug === tagged ||
                (meta(html, 'og:description') === meta(html, 'description') &&
                  seed.description
                    .replace(/\s+/g, ' ')
                    .startsWith(
                      meta(html, 'og:description')
                        .replace(/…$/, '')
                        .replaceAll('&quot;', '"')
                        .replaceAll('&#39;', "'"),
                    ))),
          ),
        onlyOneOfEachTag: pages.every(({ html }) =>
          [
            /<title>/g,
            /og:title"/g,
            /og:image"/g,
            /og:url"/g,
            /rel="canonical"/g,
            /name="description"/g,
          ].every((tag) => count(html, tag) === 1),
        ),
        imagesExist: images.every(Boolean),
        htmlEscaped:
          !attacked.includes('<script>alert') &&
          attacked.includes('&lt;script&gt;alert(1)&lt;/script&gt; $&amp; 요리'),
        secretsAbsent: pages.every(({ seed, html }) =>
          [
            seed.privateConfig.systemPrompt.slice(0, 60),
            ...seed.privateConfig.endings.map((item) => item.text.slice(0, 30)),
          ]
            .filter(Boolean)
            .every((text) => !html.includes(text)),
        ),
        trailingSlashWorks: slashed.status === 200 && slashed.html === pages[0].html,
        hiddenWorkIsMissing: missing.every(
          (page) =>
            page.status === 404 &&
            page.robots === 'noindex' &&
            !page.html.includes('달빛 고양이') &&
            page.html.includes('id="root"'),
        ),
        sitemapComplete:
          sitemap.status === 200 &&
          listed.join() ===
            publicWorks
              .map((work) => work.id)
              .sort()
              .join(),
        pageSurvivesApiFailure: offline.status === 200 && offline.html.includes('id="root"'),
        sitemapFailsLoudly: offlineMap.status === 503,
      };
    } finally {
      globalThis.fetch = api;
      process.env = env;
      await world.db.query("UPDATE works SET visibility='public' WHERE id=$1", [
        world.workId(hidden),
      ]);
      await world.db.query('UPDATE works SET description=$2 WHERE id=$1', [
        world.workId(tagged),
        before.description,
      ]);
    }
  },
};
