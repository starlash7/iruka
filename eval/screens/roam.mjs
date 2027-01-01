import { startChrome, wait } from './browser.mjs';
import { openSite } from './site.mjs';

// Presses everything the way an impatient reader would and reports whatever breaks: an empty page, the
// "something went wrong" screen, an error in the console, a failed request, a link to nowhere.
// Usage: npm run eval:roam            about a minute
//        npm run eval:roam -- 20 7    20 seconds, with 7 as the seed of the random order
//        npm run eval:roam -- 20 7 translated    only the visitors in that trouble
const seconds = Number(process.argv[2] ?? 50),
  seed = Number(process.argv[3] ?? 1),
  only = process.argv[4];
/** The same seed presses in the same order as long as the pages answer the same way. */
function dice(start) {
  let state = start >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
/** What the model answers: scenes that gain points, end episodes, miss their marks or say almost nothing. */
const scenes = [
  '*문이 열린다.*\n\n@윤서@ *고개를 든다* 오셨군요.\n\n```status\n장소: 내의원 약방\n시각: 해시\n지금 의심받는 사람: 윤서\n```\n{{stat:clue+1}}',
  '*등불이 흔들린다.* “누구냐.” 문밖에서 목소리가 들린다.\n\n```status\n장소: 회랑\n시각: 자시\n지금 의심받는 사람: 당신\n```\n{{stat:trust+1}}',
  '…',
  '*장부를 덮는다.*\n\n```status\n장소: 서고\n시각: 축시\n지금 의심받는 사람: 윤서, 당신\n```\n{{stat:clue+1}}\n{{episode:ep-1}}',
  '@윤서@ 갑시다.\n\n장소: 서고\n시각: 축시',
];
async function prepare(world, author) {
  let told = 0;
  const answer = (input) =>
      JSON.stringify(input).includes('입력 도우미')
        ? '["문을 연다","*등불을 든다*","누구세요?"]'
        : scenes[told++ % scenes.length],
    readers = {};
  for (const name of [
    author,
    'roam-a',
    'roam-b',
    'roam-c',
    'roam-d',
    'roam-e',
    'roam-f',
    'roam-g',
    'roam-h',
  ]) {
    const reader = world.reader(name),
      chats = [];
    for (const slug of name === 'roam-d'
      ? ['moonless-palace-en', 'last-train-dungeon-en']
      : ['moonless-palace', 'last-train-dungeon']) {
      const chat = await reader.open(slug);
      for (let line = 0; line < 3; line++) await chat.say('*주위를 살핀다* 누구 있어요?', answer);
      chats.push(chat.id);
    }
    readers[name] = chats;
  }
  return { readers, work: world.workId('moonless-palace') };
}
const site = await openSite(prepare),
  chrome = await startChrome(site.browserFetch),
  { readers, work } = site.chats;
const desktop = { width: 1440, height: 900, touch: false },
  phone = { width: 390, height: 844, touch: true };
const chat = (name, index = 0) => `/chat/${readers[name][index]}`;
// Each visitor is someone else, so one deleting a chat does not break it for another.
const visitors = [
  { name: site.reader, size: desktop, from: ['/studio', `/studio/${work}`, '/account'] },
  { name: site.reader, size: phone, from: [`/studio/${work}`, '/studio'] },
  { name: 'roam-a', size: desktop, from: [chat('roam-a'), chat('roam-a', 1)] },
  { name: 'roam-b', size: phone, from: [chat('roam-b'), chat('roam-b', 1)] },
  { name: 'roam-c', size: desktop, from: ['/', '/search', '/ranking', `/works/${work}`, '/chats'] },
  { name: 'roam-d', size: desktop, language: 'en', from: [chat('roam-d'), '/', '/credits'] },
  {
    name: 'roam-e',
    size: phone,
    from: ['/chats', '/favorites', '/notifications', '/personas', '/credits', '/ledger'],
  },
  {
    name: 'roam-f',
    size: desktop,
    trouble: 'translated',
    from: [chat('roam-f'), '/', `/works/${work}`],
  },
  { name: 'roam-g', size: desktop, trouble: 'unsteady', from: [chat('roam-g'), '/', '/chats'] },
  { name: 'roam-h', size: phone, trouble: 'outdated', from: ['/', '/search'] },
  { name: '', size: desktop, from: ['/', `/works/${work}`, '/login', '/search', '/chats'] },
];
/** What can go wrong around the app. It may say so, but it may never go blank. */
const troubles = {
  // Chrome's page translation puts every piece of text into <font> tags of its own.
  translated: `setInterval(()=>{if(!document.body)return;const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),texts=[];while(walk.nextNode())if(walk.currentNode.data.trim()&&!walk.currentNode.parentElement.closest('font,script,style,textarea'))texts.push(walk.currentNode);for(const text of texts){const outer=document.createElement('font'),inner=document.createElement('font');inner.textContent=text.data+'~';outer.append(inner);text.replaceWith(outer)}},120)`,
  // The connection drops, also in the middle of an answer, or something between the reader and the server answers instead of it.
  unsteady: `{const real=window.fetch;window.fetch=async(...asked)=>{const luck=Math.random();if(luck<.15)throw new TypeError('Failed to fetch');if(luck<.25)return new Response('<html>Bad gateway</html>',{status:502,headers:{'content-type':'text/html'}});if(luck<.3)return new Response('{"data":null}',{headers:{'content-type':'application/json'}});const answer=await real(...asked);if(luck>.6||!answer.url.endsWith('/turns'))return answer;return new Response(answer.body.pipeThrough(new TransformStream({transform(part,out){out.enqueue(part.slice(0,part.length/2));out.error(new TypeError('Failed to fetch'))}})),{headers:answer.headers})}}`,
  // What an older version of the site left in the browser.
  outdated: `if(first)for(const key of ['iruka:cache:works','iruka:cache:works-only','iruka:cache:ranking'])localStorage.setItem(key,Math.random()<.5?'[{"id":"old"}]':'{"old":true}')`,
};
const lines = ['안녕', '*문을 연다* 거기 누구 있어요?', '<b>x</b> & "y" 🙂', 'ㅋ'.repeat(300), ' '];
const pressed = new Map(),
  found = new Map();
/** Runs in the page: what could be pressed now, only inside the window on top when one is open. */
const look = () => {
  const top =
      document.querySelector('.ui-select-list') ??
      [...document.querySelectorAll('dialog[open], [role="dialog"]')].at(-1) ??
      document,
    shown = (item) => {
      const box = item.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(item).visibility !== 'hidden';
    },
    place = location.pathname.replace(/[0-9a-f-]{36}/g, ':id').replace(/^\/tags\/.*/, '/tags/:tag'),
    things = [
      ...top.querySelectorAll(
        'a[href], button, summary, [role="option"], [role="tab"], input[type="checkbox"], input[type="radio"], input[type="range"]',
      ),
    ].filter(
      (item) =>
        shown(item) &&
        !item.disabled &&
        item.getAttribute('aria-disabled') !== 'true' &&
        !(item.href && (item.origin !== location.origin || item.target === '_blank')),
    );
  window.roam = {
    things,
    fields: [
      ...top.querySelectorAll(
        'textarea, input:not([type]), input[type="text"], input[type="search"]',
      ),
    ].filter((item) => shown(item) && !item.disabled && !item.readOnly),
  };
  return {
    place,
    fields: window.roam.fields.length,
    things: things.map(
      (item) =>
        `${item.tagName.toLowerCase()}${item.classList[0] ? `.${item.classList[0]}` : ''} ${(item.getAttribute('aria-label') || item.innerText || item.name || '').replace(/\s+/g, ' ').replace(/\d+/g, '#').trim().slice(0, 28)}`,
    ),
  };
};
/** Runs in the page: null while it is fine. */
const wrong = () => {
  if (location.href === 'about:blank') return null;
  if (document.querySelector('.screen-guard')) return '화면이 깨져 안내가 나옴';
  if ((document.querySelector('#root')?.innerText ?? '').trim().length < 15) return '백지 화면';
  return null;
};
const note = (problem, path) => {
  const key = problem
    .split('\n')[0]
    .replace(/[0-9a-f-]{36}/g, ':id')
    .replace(/127\.0\.0\.1:\d+/g, '')
    .slice(0, 200);
  if (!found.has(key)) found.set(key, { count: 0, path: [path[0], ...path.slice(1).slice(-9)] });
  found.get(key).count++;
};
async function roam({ name, size, language = 'ko', trouble, from }, index, until) {
  const roll = dice(seed * 1000 + index),
    path = [];
  let tab;
  // A page that never answers is stuck, and that is a finding too. Its tab is left behind.
  const ask = (expression) =>
    Promise.race([
      tab.run(expression),
      wait(5000).then(() => {
        throw new Error('stuck');
      }),
    ]);
  let next = 0,
    since = 0;
  const start = async () => {
    const at = from[next++ % from.length];
    path.splice(0, path.length, `${trouble ?? (name || '비로그인')} ${size.width} ${at}`);
    since = 0;
    tab?.close();
    tab = await chrome.tab(size);
    await tab.open(
      site.url + at,
      `if(location.href!=='about:blank'){const first=!sessionStorage.getItem('here');
      if(first){sessionStorage.setItem('here','1');localStorage.setItem('iruka-language','${language}');localStorage.setItem('signed-in','${name}')}
      window.confirm=()=>true;window.alert=()=>{};window.prompt=()=>'';window.open=()=>null;window.print=()=>{};
      ${troubles[trouble] ?? ''}}`,
    );
    await tab.until("document.querySelector('#main')?.innerText.trim().length>20", 8000);
  };
  await start();
  while (Date.now() < until) {
    try {
      // Back from the first page leads out of the site.
      if (await ask("location.href==='about:blank'")) await start();
      const { place, things, fields } = await ask(`(${look})()`),
        luck = roll();
      if (fields && luck < 0.18) {
        const line = lines[Math.floor(roll() * lines.length)];
        await ask(
          `(()=>{const all=window.roam.fields,field=all[${Math.floor(roll() * fields)}];field.focus();Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),'value').set.call(field,${JSON.stringify(line)}.slice(0,field.maxLength>0?field.maxLength:undefined));field.dispatchEvent(new Event('input',{bubbles:true}))})()`,
        );
        path.push(`쓰기 "${line.slice(0, 12)}"`);
      } else if (luck < 0.21) {
        await tab.key('Escape');
        path.push('Esc');
      } else if (luck < 0.24) {
        path.push('뒤로');
        await ask('history.back()');
      } else if (things.length) {
        // What was pressed least comes first, so rare buttons get their turn too.
        const counts = things.map((thing) => pressed.get(`${place} ${thing}`) ?? 0),
          least = Math.min(...counts),
          open = things.flatMap((_, at) => (counts[at] === least ? [at] : [])),
          at = open[Math.floor(roll() * open.length)],
          key = `${place} ${things[at]}`;
        pressed.set(key, (pressed.get(key) ?? 0) + 1);
        path.push(things[at]);
        await ask(
          `(()=>{const thing=window.roam.things[${at}];thing.scrollIntoView({block:'center'});thing.click()})()`,
        );
      } else since = 99;
      // Often too quick for the page to finish, the way people press.
      await wait(roll() < 0.4 ? 40 : 220);
      let problem = await ask(`(${wrong})()`);
      if (problem) {
        await wait(1500);
        problem = await ask(`(${wrong})()`);
      }
      if (
        await ask("/찾을 수 없|not found/i.test(document.querySelector('#main h1')?.innerText??'')")
      )
        note(`없는 페이지로 감: ${await ask('location.pathname')}`, path);
      for (const error of tab.errors.splice(0)) {
        // Going back to a chat one has just deleted: the page says it is gone.
        if (/^404 .*\/api\/chats\/[^/]+\/view$/.test(error)) continue;
        // In trouble a request may fail; the code still may not. What is outdated shows by failing once.
        if (
          !trouble ||
          (trouble !== 'outdated' &&
            /^(Uncaught )?\w*Error:/.test(error) &&
            !error.includes('Failed to fetch'))
        )
          note(`오류: ${error}`, path);
      }
      if (problem) note(`${problem} ${await ask('location.href')}`, path);
      if (problem || ++since > 45) await start();
    } catch (error) {
      // The page was being replaced under the press.
      if (error.message === 'stuck') {
        note('화면이 5초 넘게 멈춤', path);
        await start();
      } else if (!/context|navigat|Cannot find|roam/i.test(error.message))
        note(`검사 오류: ${error.message}`, path);
      await wait(250);
    }
  }
  tab.close();
}
try {
  const until = Date.now() + seconds * 1000;
  await Promise.all(
    visitors
      .map((visitor, index) => [visitor, index])
      .filter(([{ trouble }]) => !only || trouble === only)
      .map(([visitor, index]) => roam(visitor, index, until)),
  );
} finally {
  await chrome.close();
  await site.close();
}
for (const [problem, { count, path }] of found)
  console.log(`실패  ${problem}  (${count}번)\n      ${path.join(' → ')}`);
console.log(
  `\n서로 다른 것 ${pressed.size}개를 ${[...pressed.values()].reduce((sum, count) => sum + count, 0)}번 눌렀고, 문제 ${found.size}가지.`,
);
process.exit(found.size ? 1 : 0);
