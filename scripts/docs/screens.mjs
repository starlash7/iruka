import { writeFile } from 'node:fs/promises';
import { startChrome, wait } from '../../eval/screens/browser.mjs';
import { openSite } from '../../eval/screens/site.mjs';

// Draws the README's two pictures of the app from the app as it is now, in both languages,
// and the one a link to the site shows in a messenger (public/brand/share.jpg).
// People meet Iruka on a computer first, so the pictures are of the website, not of a phone.
// Usage: node --experimental-strip-types scripts/docs/screens.mjs [screens|studio|share]
const only = process.argv[2] ?? '';
const story = {
  en: {
    slug: 'last-train-dungeon-en',
    title: 'Last Train to the Dungeon',
    others: ['villainess-tea-en', 'moonless-palace-en'],
    head: 'Your choices. Your ending.',
    lead: 'AI story chat',
    tab: '4. Episodes',
    line: '*I follow the stairs down to the platform*',
    options: ['Take the First Train line and escape', 'Take the Deep line to the bottom'],
    first: '*The gate lights up.*\n\n@Seha@ Right side. Now.',
    fork: '*Only two lines stay lit on the map: one climbs, one drops off the edge.*\n\n@Seha@ This is where it splits. First Train goes up, Deep line goes down. We only get one.',
    after:
      '*The platform tilts. Far down the track one headlight comes on, and the doors begin to close.*\n\n@Seha@ Good choice. Grab my sleeve and do not look down.\n\n*She cuts the closing bell in half with her sword.*\n\n@Seha@ Now. Jump!',
    end: '*The gate opens.*\n\n@Seha@ Told you. First train.',
  },
  ko: {
    slug: 'last-train-dungeon',
    title: '막차는 던전행',
    others: ['villainess-tea', 'moonless-palace'],
    head: '내 선택으로 결말까지 가는 이야기',
    lead: 'AI 스토리 채팅',
    tab: '4. 회차',
    line: '*계단을 따라 승강장으로 내려간다*',
    options: ['첫차 노선으로 탈출한다', '최하층 노선으로 내려간다'],
    first: '*개찰구에 불이 들어온다.*\n\n@세하@ 오른쪽이야. 지금.',
    fork: '*노선도의 불이 두 줄만 남는다. 하나는 위로, 하나는 지도 밖으로 떨어진다.*\n\n@세하@ 여기서 갈려. 위는 첫차, 아래는 최하층. 하나만 탈 수 있어.',
    after:
      '*승강장이 기운다. 선로 끝에서 전조등 하나가 켜지고, 문이 닫히기 시작한다.*\n\n@세하@ 잘 골랐어. 내 소매 잡고, 아래는 보지 마.\n\n*세하가 울리던 종을 칼로 반 토막 낸다.*\n\n@세하@ 지금이야. 뛰어!',
    end: '*개찰구가 열린다.*\n\n@세하@ 말했지. 첫차라고.',
  },
};
/** Readers of the sample story: how far each came, and which way they turned at the fork. */
const sample = [0, 1, 1, 1, 'up', 'up', 'up', 'up!', 'up!', 'down', 'down!'];
async function play(world, name, { slug, line, options, first, fork, after, end }, far) {
  const chat = await world.reader(name).open(slug);
  if (far === 0) return chat.id;
  await chat.say(line, `${first}\n{{stat:pass+1}}\n{{episode:ep-1}}`);
  if (far === 1) return chat.id;
  await chat.say(line, `${fork}\n{{stat:pass+1}}\n{{episode:ep-2}}`);
  if (far === 2) return chat.id;
  const up = far.startsWith('up');
  await chat.say(options[up ? 0 : 1], `${after}\n{{stat:bond+2}}`);
  if (far.endsWith('!')) await chat.say(line, `${end}\n{{episode:${up ? 'ep-3' : 'ep-4'}}}`);
  return chat.id;
}
async function prepare(world, author) {
  const chats = {};
  for (const [language, text] of Object.entries(story)) {
    for (const [index, far] of sample.entries())
      await play(world, `${language}-${index}`, text, far);
    for (const name of [`${language}-me`, author])
      for (const slug of text.others) await world.reader(name).open(slug);
    chats[language] = {
      work: world.workId(text.slug),
      chosen: await play(world, `${language}-me`, text, 'up'),
    };
  }
  return chats;
}
const css = `<style>
  html,body{margin:0;background:none}
  .shot{position:relative;overflow:hidden;width:var(--w);height:var(--h);border-radius:24px;word-break:keep-all;
    background:radial-gradient(1100px 700px at 50% 62%,#ffc9dd,transparent 72%),linear-gradient(#fff6fa,#ffeaf2)}
  .shot header{position:absolute;inset:44px 0 auto;display:grid;justify-items:center;gap:14px;text-align:center}
  .shot h1{margin:0;font-size:58px;font-weight:700;line-height:1.25;color:#18181b}
  .shot header p{margin:0;font-size:24px;color:#716a76}
  .window{position:absolute;overflow:hidden;border-radius:16px;background:#fff;box-shadow:0 0 0 1px #f3c9da,0 30px 80px #b0235a33}
  .window i{display:flex;gap:8px;align-items:center;height:34px;padding-left:16px;border-bottom:1px solid #f5e3eb}
  .window i::before{content:'';width:11px;height:11px;border-radius:9px;background:#ffb7d0;box-shadow:19px 0 #ffb7d0,38px 0 #ffb7d0}
  .window img,.panel img{display:block;width:100%}
  .shot.share{border-radius:0;background:radial-gradient(700px 620px at 78% 60%,#ffc9dd,transparent 72%),linear-gradient(#fff6fa,#ffeaf2)}
  .share header{inset:0 auto 0 64px;width:430px;align-content:center;justify-items:start;gap:0;text-align:left}
  .share h1{margin-top:36px;font-size:46px}
  .share header p{margin-top:16px;font-size:26px}
  .panel{position:absolute;overflow:hidden;border-radius:22px;box-shadow:0 24px 70px #b0235a40}
</style>`;
const frame = (picture, style) =>
  `<div class="window" style="${style}"><i></i><img src="${picture}"></div>`;

const site = await openSite(prepare),
  chrome = await startChrome(site.browserFetch);
/** What one page looks like on a computer, sharp enough to be shown large. */
async function shoot(tab, path, { as, language, before, part }) {
  await tab.open(
    site.url + path,
    `localStorage.setItem('iruka-language','${language}');localStorage.setItem('signed-in','${as}')`,
  );
  await tab.until(
    `document.querySelector('#main')?.innerText.trim().length>20&&!document.querySelector('#main [aria-busy="true"]')`,
  );
  await wait(700);
  if (before) await tab.run(before);
  await tab.until('[...document.images].every((image)=>image.complete)');
  await wait(400);
  // Only one part of the page: everything around it is cut away.
  if (part)
    await tab.run(
      `(()=>{const part=document.querySelector('${part}');document.body.replaceChildren(part);document.body.style.cssText='margin:0;background:none';part.style.cssText='margin:0;width:560px;padding:10px 24px 18px;background:#fff';scrollTo(0,0)})()`,
    );
  const size = part
    ? await tab.run(
        `(()=>{const box=document.querySelector('${part}').getBoundingClientRect();return {width:560,height:Math.floor(box.height)}})()`,
      )
    : {};
  return `data:image/png;base64,${(await tab.picture(size)).toString('base64')}`;
}
async function draw(
  name,
  language,
  height,
  body,
  { file = `docs/assets/readme-${name}-${language}.webp`, width = 1600, ...kind } = {},
) {
  const tab = await chrome.tab({ width, height, touch: false });
  await tab.resize({ deviceScaleFactor: 1 });
  // The app's own page lends its fonts and logo.
  await tab.open(`${site.url}/nope`, `localStorage.setItem('iruka-language','${language}')`);
  await tab.until(`document.querySelector('#main')?.innerText`);
  await tab.run(
    `document.body.innerHTML=${JSON.stringify(`${css}<div class="shot ${name}" style="--w:${width}px;--h:${height}px">${body}</div>`)};document.fonts.ready.then(()=>Promise.all([...document.images].map((image)=>image.decode()))).then(()=>1)`,
  );
  await writeFile(
    new URL(`../../${file}`, import.meta.url),
    await tab.picture({ format: 'webp', quality: 88, scale: 1.5, width, height, ...kind }),
  );
  console.log(`${file}  ${width}×${height}`);
}
try {
  await Promise.all(
    Object.entries(story).map(async ([language, text]) => {
      const { work, chosen } = site.chats[language],
        me = `${language}-me`,
        tab = await chrome.tab({ width: 1280, height: 800, touch: false });
      await tab.resize({ deviceScaleFactor: 2 });
      if ('screens'.includes(only)) {
        const chat = await shoot(tab, `/chat/${chosen}`, { as: me, language }),
          home = await shoot(tab, '/', {
            as: me,
            language,
            // The banner starts with any of the works; this picture is about one story.
            before: `document.querySelector('.home-masthead-peek[aria-label*=${JSON.stringify(text.title)}]')?.click()`,
          });
        await draw(
          'screens',
          language,
          1000,
          `<header><img src="/brand/iruka-logo-pink.webp" width="266" height="66" alt=""><h1>${text.head}</h1><p>${text.lead}</p></header>
          ${frame(home, 'right:48px;top:300px;width:1000px')}${frame(chat, 'left:48px;top:372px;width:1000px')}`,
        );
      }
      // One picture for both languages: a messenger does not say who will read the link.
      if (language === 'ko' && 'share'.includes(only)) {
        const home = await shoot(tab, '/', { as: me, language });
        await draw(
          'share',
          language,
          630,
          `<header><img src="/brand/iruka-logo-pink.webp" width="226" height="56" alt=""><h1>${text.head}</h1><p>${story.en.head}</p></header>
          ${frame(home, 'left:560px;top:92px;width:900px')}`,
          { file: 'public/brand/share.jpg', width: 1200, format: 'jpeg', quality: 86, scale: 1 },
        );
      }
      if ('studio'.includes(only)) {
        const editor = await shoot(tab, `/studio/${work}`, {
            as: site.reader,
            language,
            before: `[...document.querySelectorAll('[role=tab]')].find((tab)=>tab.textContent.trim()===${JSON.stringify(text.tab)}).click()`,
          }),
          numbers = await shoot(tab, `/studio/${work}`, {
            as: site.reader,
            language,
            // Whoever reads the README may read the story next, so its endings stay unnamed.
            before: `document.querySelector('.studio-insights-body > section:last-child').remove()`,
            part: '.studio-insights',
          });
        await draw(
          'studio',
          language,
          900,
          `${frame(editor, 'left:64px;top:64px;width:1180px')}<div class="panel" style="right:64px;top:300px;width:560px"><img src="${numbers}"></div>`,
        );
      }
    }),
  );
} finally {
  await chrome.close();
  await site.close();
}
process.exit(0);
