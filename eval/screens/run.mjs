import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, wait } from './browser.mjs';
import { findProblems } from './check.mjs';
import { openSite } from './site.mjs';

// Usage: npm run eval:screens             every screen, phone and desktop, Korean and English
//        npm run eval:screens -- chat     only screens whose name contains "chat"
const only = process.argv[2] ?? '',
  folder = fileURLToPath(new URL('../../.context/screens/', import.meta.url));
const sizes = [
  { width: 360, height: 740, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 1280, height: 900, touch: false },
];
const site = await openSite(),
  chrome = await startChrome(site.browserFetch);
/** `press` opens something on the page before it is checked; `out` visits without a login, `from` opens at that width first, like a phone that is turned. */
const screens = ({ work, fresh, fork, end }) => [
  { name: 'home', path: '/' },
  { name: 'home-out', path: '/', out: true },
  { name: 'ranking', path: '/ranking' },
  { name: 'search', path: '/search' },
  { name: 'tag', path: `/tags/${encodeURIComponent('로맨스')}` },
  { name: 'work', path: `/works/${work}` },
  { name: 'work-out', path: `/works/${work}`, out: true },
  { name: 'chat-fresh', path: `/chat/${fresh}` },
  { name: 'chat-fork', path: `/chat/${fork}` },
  { name: 'chat-end', path: `/chat/${end}` },
  {
    name: 'chat-settings',
    path: `/chat/${fork}`,
    press: '.chat-header button[aria-expanded]',
    within: '.chat-settings',
  },
  { name: 'chat-turned', path: `/chat/${fork}`, from: 900 },
  { name: 'chats', path: '/chats' },
  { name: 'favorites', path: '/favorites' },
  { name: 'notifications', path: '/notifications' },
  { name: 'studio', path: '/studio' },
  { name: 'editor', path: `/studio/${work}` },
  { name: 'account', path: '/account' },
  { name: 'personas', path: '/personas' },
  { name: 'credits', path: '/credits' },
  { name: 'ledger', path: '/ledger' },
  { name: 'login', path: '/login', out: true },
  { name: 'missing', path: '/no-such-page' },
];
const ready =
  "document.querySelector('#main')?.innerText.trim().length>20&&!document.querySelector('#main [aria-busy=\"true\"]')&&document.fonts.status==='loaded'";
async function visit(tab, { path, press, out, from, language }) {
  if (from) await tab.resize({ width: from });
  await tab.open(
    site.url + path,
    `localStorage.setItem('iruka-language','${language}');localStorage.setItem('signed-in','${out ? '' : site.reader}')`,
  );
  const problems = (await tab.until(ready)) ? [] : ['화면이 10초 안에 다 뜨지 않음'];
  if (from) await tab.resize();
  if (press) {
    if (await tab.until(`document.querySelector(${JSON.stringify(press)})`, 3000))
      await tab.run(`document.querySelector(${JSON.stringify(press)}).click()`);
    else problems.push(`누를 것이 없음: ${press}`);
  }
  await wait(300);
  return problems;
}
const check = (tab, touch, within = '') =>
  tab.run(`(${findProblems})(${touch},${JSON.stringify(within)})`);
/** Breaks a page on purpose first. A check that never fails proves nothing. */
async function prove() {
  const tab = await chrome.tab(sizes[0]);
  await visit(tab, { path: `/works/${site.chats.ko.work}`, language: 'ko' });
  const breaks = {
      넘침: "document.querySelector('#main').insertAdjacentHTML('beforeend','<div style=\"width:900px;height:9px\">넓은 줄</div>')",
      덮여: 'document.querySelector(\'#main\').insertAdjacentHTML(\'beforeend\',\'<div style="position:relative"><button style="height:50px">시작</button><div style="position:absolute;inset:0;background:pink">그림</div></div>\')',
      '터치 영역':
        "document.querySelector('#main').insertAdjacentHTML('beforeend','<button style=\"height:20px;min-height:0\">작은 버튼</button>')",
      잘림: "document.querySelector('#main').insertAdjacentHTML('beforeend','<h2 style=\"width:40px;overflow:hidden;white-space:nowrap\">아주 긴 제목이 잘린다</h2>')",
      '그림이 안':
        'document.querySelector(\'#main\').insertAdjacentHTML(\'beforeend\',\'<img src="data:image/png;base64,AA" width="20" height="20">\')',
      '안내 문구':
        'document.querySelector(\'#main\').insertAdjacentHTML(\'beforeend\',\'<textarea rows="1" style="width:90px;height:44px" placeholder="두 줄로 넘어가는 아주 긴 안내 문구예요"></textarea>\')',
    },
    missed = [];
  for (const [word, breakIt] of Object.entries(breaks)) {
    const before = new Set(await check(tab, true));
    await tab.run(breakIt);
    await wait(80);
    if (!(await check(tab, true)).some((problem) => !before.has(problem) && problem.includes(word)))
      missed.push(word);
    await tab.run("document.querySelector('#main').lastElementChild.remove()");
  }
  tab.close();
  if (missed.length) throw new Error(`일부러 망가뜨린 화면을 못 잡았어요: ${missed.join(', ')}`);
}
let failed = 0,
  total = 0;
try {
  await prove();
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const found = new Map();
  // One tab per size and language, all at once.
  await Promise.all(
    sizes.flatMap((size) =>
      Object.entries(site.chats).map(async ([language, chats]) => {
        const tab = await chrome.tab(size);
        for (const screen of screens(chats).filter((item) => item.name.includes(only))) {
          const problems = await visit(tab, { ...screen, language });
          writeFileSync(
            `${folder}${screen.name}-${size.width}-${language}.png`,
            await tab.picture(),
          );
          problems.push(
            ...(await check(tab, size.touch, screen.within)),
            ...tab.errors.map((error) => `오류: ${error.split('\n')[0].slice(0, 160)}`),
          );
          total++;
          if (problems.length) {
            failed++;
            for (const problem of new Set(problems)) {
              const key = `${screen.name}\t${problem}`;
              found.set(key, [...(found.get(key) ?? []), `${size.width}/${language}`]);
            }
          }
        }
        tab.close();
      }),
    ),
  );
  for (const [key, where] of [...found].sort(([a], [b]) => a.localeCompare(b))) {
    const [name, problem] = key.split('\t');
    console.log(`실패  ${name}  ${problem}  (${where.join(', ')})`);
  }
  if (!total) throw new Error(`"${only}"에 맞는 화면이 없어요.`);
  console.log(`\n화면 ${total - failed}/${total} 통과. 스크린샷: ${folder}`);
} finally {
  await chrome.close();
  await site.close();
}
process.exit(failed ? 1 : 0);
