import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, wait } from './browser.mjs';
import { findProblems } from './check.mjs';
import { draftTitle, openSite } from './site.mjs';

// Usage: npm run eval:screens             every screen, phone and desktop, Korean and English
//        npm run eval:screens -- chat     only screens whose name contains "chat"
const only = process.argv[2] ?? '',
  folder = fileURLToPath(new URL('../../.context/screens/', import.meta.url));
const sizes = [
  { width: 360, height: 740, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 1280, height: 900, touch: false },
  { width: 1920, height: 1080, touch: false },
];
const site = await openSite(),
  chrome = await startChrome(site.browserFetch);
/** `press` (and `then`) open something on the page before it is checked; `show` scrolls to what sits below the first screen for the picture; `out` visits without a login, `from` opens at that width first, like a phone that is turned. */
const screens = ({ work, fresh, fork, end, old }) => [
  { name: 'home', path: '/' },
  { name: 'home-out', path: '/', out: true },
  { name: 'ranking', path: '/ranking' },
  { name: 'ranking-foot', path: '/ranking', show: '.site-footer' },
  { name: 'search', path: '/search' },
  { name: 'search-kind', path: '/search', press: '.discovery-filters .ui-select' },
  { name: 'tag', path: `/tags/${encodeURIComponent('로맨스')}` },
  { name: 'work', path: `/works/${work}` },
  {
    name: 'work-menu',
    path: `/works/${work}`,
    press: '.reader-profile-trigger',
    within: '.reader-profile-popover',
  },
  {
    name: 'work-start',
    path: `/works/${work}`,
    press: '.work-start-action button:last-of-type',
    within: 'dialog[open]',
  },
  {
    name: 'work-start-model',
    path: `/works/${work}`,
    press: '.work-start-action button:last-of-type',
    then: 'dialog[open] .ui-select:last-of-type',
    within: '.ui-select-list',
  },
  { name: 'work-out', path: `/works/${work}`, out: true },
  { name: 'chat-fresh', path: `/chat/${fresh}` },
  { name: 'chat-fork', path: `/chat/${fork}` },
  { name: 'chat-end', path: `/chat/${end}` },
  { name: 'chat-end-share', path: `/chat/${end}`, show: '.ending-buttons' },
  {
    name: 'chat-settings',
    path: `/chat/${fork}`,
    press: '.chat-header button[aria-expanded]',
    within: '.chat-settings',
  },
  {
    name: 'chat-model',
    path: `/chat/${fork}`,
    press: '.chat-header button[aria-expanded]',
    then: '.chat-settings .ui-select',
    within: '.ui-select-list',
  },
  {
    name: 'chat-find',
    path: `/chat/${fork}`,
    press: '.chat-header button[aria-expanded]',
    then: '.chat-find',
  },
  {
    name: 'chat-delete',
    path: `/chat/${fork}`,
    press: '.chat-message:last-of-type .chat-message-tools button:last-of-type',
    within: 'dialog[open]',
  },
  { name: 'chat-old', path: `/chat/${old}` },
  { name: 'chat-turned', path: `/chat/${fork}`, from: 900 },
  { name: 'chats', path: '/chats' },
  {
    name: 'chats-edit',
    path: '/chats',
    press: '.library-chat-tools button',
    within: 'dialog[open]',
  },
  { name: 'favorites', path: '/favorites' },
  { name: 'notifications', path: '/notifications' },
  { name: 'studio', path: '/studio' },
  { name: 'studio-works', path: '/studio', show: '.studio-work' },
  {
    name: 'studio-delete',
    path: '/studio',
    press: '.studio-work-delete',
    within: 'dialog[open]',
  },
  { name: 'editor', path: `/studio/${work}` },
  {
    name: 'editor-images',
    path: `/studio/${work}`,
    press: '[role="tab"][id$="-assets"]',
  },
  {
    name: 'editor-more',
    path: `/studio/${work}`,
    press: '[role="tab"][id$="-advanced"]',
    then: '.studio-advanced details:has(.studio-check) > summary',
    show: '.studio-advanced .studio-check',
  },
  { name: 'account', path: '/account' },
  { name: 'personas', path: '/personas' },
  {
    name: 'personas-new',
    path: '/personas',
    press: '.page-heading .ui-button--primary',
    within: 'dialog[open]',
  },
  { name: 'credits', path: '/credits' },
  { name: 'ledger', path: '/ledger' },
  { name: 'login', path: '/login', out: true },
  { name: 'missing', path: '/no-such-page' },
];
const ready =
  "document.querySelector('#main')?.innerText.trim().length>20&&!document.querySelector('#main [aria-busy=\"true\"]')&&document.fonts.status==='loaded'";
async function visit(tab, { path, press, then, within, show, out, from, language, before = '' }) {
  if (from) await tab.resize({ width: from });
  await tab.open(
    site.url + path,
    `localStorage.setItem('iruka-language','${language}');localStorage.setItem('signed-in','${out ? '' : site.reader}');${before}`,
  );
  const problems = (await tab.until(ready)) ? [] : ['화면이 10초 안에 다 뜨지 않음'];
  if (from) await tab.resize();
  for (const target of [press, then].filter(Boolean)) {
    // A picker is locked while its choices load, and pressing it then opens nothing.
    const found = `document.querySelector(${JSON.stringify(`:is(${target}):not(:disabled)`)})`;
    if (await tab.until(found, 3000)) await tab.run(`${found}.click()`);
    else problems.push(`누를 것이 없음: ${target}`);
  }
  // Without its panel the whole page would be judged, and a closed panel looks like dozens of covered buttons.
  if (within && !(await tab.until(`document.querySelector(${JSON.stringify(within)})`, 3000)))
    problems.push(`열리지 않음: ${within}`);
  if (show && !(await tab.until(`document.querySelector('${show}')`, 3000)))
    problems.push(`보여 줄 것이 없음: ${show}`);
  if (show) await tab.run(`document.querySelector('${show}').scrollIntoView({ block: 'center' })`);
  await wait(300);
  return problems;
}
const check = (tab, touch, within = '') =>
  tab.run(`(${findProblems})(${touch},${JSON.stringify(within)})`);
/** Breaks a page on purpose first. A check that never fails proves nothing. */
async function prove() {
  const tab = await chrome.tab(sizes[0]);
  // The first page a fresh browser opens is the slowest. On a busy CI machine eight tabs doing that at once ran out of time.
  await visit(tab, { path: '/', language: 'ko' });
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
      '정해 둔 버튼':
        "document.querySelector('#main').insertAdjacentHTML('beforeend','<button class=\"ui-button ui-button--primary\" style=\"font-size:15px\">다른 크기</button>')",
      '공용 버튼이':
        "document.querySelector('#main').insertAdjacentHTML('beforeend','<button style=\"background:var(--accent)\">따로 만든 버튼</button>')",
      '고르는 칩':
        "document.querySelector('#main').insertAdjacentHTML('beforeend','<div><button aria-pressed=\"true\">하나</button><button aria-pressed=\"false\">둘</button></div>')",
      '탭의 모양':
        'document.querySelector(\'#main\').insertAdjacentHTML(\'beforeend\',\'<div role="tablist"><button role="tab" aria-selected="true">첫 탭</button></div>\')',
      '입력칸의 모양':
        "document.querySelector('#main').insertAdjacentHTML('beforeend','<input value=\"따로 만든 입력칸\" style=\"height:48px\">')",
      '두 줄로 잘림':
        "document.querySelector('#main').insertAdjacentHTML('beforeend','<p style=\"width:50px;word-break:break-all\">달이 없는 밤이었어요</p>')",
      '흐려 읽기':
        "document.querySelector('#main').insertAdjacentHTML('beforeend','<p style=\"color:#bbb;background:#fff\">흐린 글</p>')",
      '맨 아래에도':
        "document.querySelector('#main').insertAdjacentHTML('beforeend','<div class=\"site-footer\"><div class=\"language-picker\">English</div></div>')",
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
/** What a reader does to a line already sent. After each step the story has to go on, never stop at a line nobody answers. */
async function changeLines() {
  const tab = await chrome.tab(sizes[1]),
    problems = [],
    lines = `[...document.querySelectorAll('[data-message-id]')]`,
    tool = (label) =>
      `[...${lines}.at(-1).querySelectorAll('button')].find((item)=>item.getAttribute('aria-label')==='${label}')`,
    write = (field, text) =>
      `(()=>{const field=document.querySelector('${field}');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,'${text}');field.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    answered = (text) =>
      tab.until(
        `${lines}.at(-1).classList.contains('chat-message--assistant')&&${lines}.at(-2).innerText.includes('${text}')&&${lines}.filter((item)=>item.classList.contains('chat-message--user')).length===1`,
        4000,
      ),
    dropAnswer = async () => {
      await tab.run(`${tool('삭제')}.click()`);
      await tab.until("document.querySelector('dialog[open] .ui-button--danger')", 2000);
      await tab.run("document.querySelector('dialog[open] .ui-button--danger').click()");
      return tab.until(`${lines}.at(-1).classList.contains('chat-message--user')`, 4000);
    };
  /** A real answer takes a moment. Until it comes the reader has to see what they said, once, and an empty field. */
  const send = async (text) => {
    await tab.run(write('.chat-composer textarea', text));
    await wait(100);
    await tab.run("window.slow=1200;document.querySelector('.chat-composer .chat-send').click()");
    await wait(600);
    const { said, left } = await tab.run(
      `({said:[...document.querySelectorAll('.chat-message--user')].filter((item)=>item.innerText.includes('${text}')).length,left:document.querySelector('.chat-composer textarea').value})`,
    );
    if (said !== 1) problems.push(`답을 기다리는 동안 내 말이 ${said}번 보임: ${text}`);
    if (left) problems.push(`보낸 말이 입력칸에 그대로 남음: ${text}`);
  };
  await visit(tab, {
    path: `/chat/${site.chats.ko.sent}`,
    language: 'ko',
    before:
      "const send=window.fetch;window.fetch=async(...call)=>{const url=String(call[0]?.url??call[0]);if(window.slow&&url.includes('/turns'))await new Promise((done)=>setTimeout(done,window.slow));if(window.slowPearls&&url.includes('/credits'))await new Promise((done)=>setTimeout(done,window.slowPearls));return send(...call)}",
  });
  await tab.run(
    `[...${lines}.at(-2).querySelectorAll('button')].find((item)=>item.getAttribute('aria-label')==='수정').click()`,
  );
  await tab.until("document.querySelector('dialog[open] textarea')", 2000);
  await tab.run(write('dialog[open] textarea', '장부를 다시 본다'));
  await wait(100);
  await tab.run("document.querySelector('dialog[open] .reader-start button').click()");
  if (!(await answered('장부를 다시 본다'))) problems.push('고친 말에 답이 오지 않음');
  else {
    await dropAnswer();
    await tab.run(`${tool('재생성')}?.click()`);
    if (!(await answered('장부를 다시 본다'))) problems.push('답을 지운 뒤 다시 받을 수 없음');
    else {
      await dropAnswer();
      await tab.run('window.slowPearls=2000');
      await send('문을 연다');
      if (!(await answered('문을 연다'))) problems.push('답을 지운 뒤 새로 쓴 말이 막힘');
      else {
        await tab.run(write('.chat-composer textarea', '등불을 든다'));
        await wait(200);
        if (await tab.run("document.querySelector('.chat-composer .chat-send').disabled"))
          problems.push('답을 받은 뒤 펄을 다시 세는 동안 다음 말을 보낼 수 없음');
        await tab.run('window.slowPearls=0');
        await send('등불을 든다');
        if (!(await tab.until("document.querySelector('.chat-send').textContent==='보내기'", 4000)))
          problems.push('다음 말의 답이 끝나지 않음');
        // The model takes three seconds. Stop has to end the reply at once and give the words back.
        site.answer(() => wait(3000).then(() => '늦게 온 답'));
        await tab.run('window.slow=0');
        await tab.run(write('.chat-composer textarea', '멈출 말'));
        await wait(100);
        await tab.run("document.querySelector('.chat-composer .chat-send').click()");
        await wait(500);
        await tab.run("document.querySelector('.chat-composer .chat-send').click()");
        const stopped = await tab.until(
          "document.querySelector('.chat-send').textContent==='보내기'&&document.querySelector('.chat-announcement').textContent==='응답을 중단했어요.'&&document.querySelector('.chat-composer textarea').value==='멈출 말'&&!document.querySelector('.chat-inline-error')",
          1500,
        );
        if (!stopped) problems.push('중단을 눌러도 답변이 바로 멈추지 않음');
      }
    }
  }
  problems.push(...tab.errors.map((error) => `오류: ${error.split('\n')[0].slice(0, 160)}`));
  tab.close();
  return problems;
}
/** A value of the status window is pressed: it says when it changed and leads to that scene, and one press leads back. */
async function followStatus() {
  const tab = await chrome.tab(sizes[2]),
    problems = [];
  await visit(tab, { path: `/chat/${site.chats.ko.fork}`, language: 'ko' });
  const card = (label) =>
    `[...document.querySelectorAll('.chat-status.is-open button.chat-status-item')].find((item)=>item.innerText.includes('${label}'))`;
  if (!(await tab.run(`!!${card('단서')}`))) problems.push('누를 수 있는 점수가 없음');
  else {
    const faces = await tab.run(`${card('의심받는')}.querySelectorAll('img').length`);
    if (faces !== 1) problems.push(`의심받는 사람의 얼굴이 ${faces}개`);
    await tab.run(`${card('단서')}.click()`);
    await wait(200);
    const told = await tab.run(
      "[...document.querySelectorAll('.chat-status-trail button')].map((item)=>item.innerText.replace(/\\s+/g,' ').trim())",
    );
    if (!told[0]?.startsWith('1화 +3 그릇을 들어') || told.length !== 1)
      problems.push(`단서가 바뀐 장면이 다름: ${told.join()}`);
    writeFileSync(`${folder}status-follow-1280-ko.png`, await tab.picture());
    await tab.run("document.querySelector('.chat-status-trail button')?.click()");
    await wait(300);
    const place = () =>
      tab.run(
        "(()=>{const list=document.querySelector('.chat-messages'),scene=document.querySelector('.chat-message--found');return {seen:!!scene&&Math.abs(scene.getBoundingClientRect().top-list.getBoundingClientRect().top)<60,end:list.scrollHeight-list.clientHeight-list.scrollTop<90}})()",
      );
    if (!(await place()).seen) problems.push('눌러도 그 장면으로 가지 않음');
    await tab.run("document.querySelector('.chat-latest')?.click()");
    await wait(300);
    if (!(await place()).end) problems.push('지금 장면으로 돌아오지 않음');
    // Closing the list once took the whole screen down: Chrome's scroll calls return a promise, and React ran it as a cleanup.
    await tab.run(`${card('단서')}?.click()`);
    await wait(200);
    if (await tab.run("!!document.querySelector('.chat-status-trail')"))
      problems.push('다시 눌러도 목록이 닫히지 않음');
    if (!(await tab.run("!!document.querySelector('.chat-composer textarea')")))
      problems.push('목록을 닫으면 화면이 백지가 됨');
  }
  // On a phone the values stand under each other, so the list has to open right below the one pressed.
  const phone = await chrome.tab(sizes[1]);
  await visit(phone, { path: `/chat/${site.chats.ko.fork}`, language: 'ko' });
  await phone.run(`${card('장소')}?.click()`);
  await wait(300);
  const gap = await phone.run(
    `(document.querySelector('.chat-status-trail')?.getBoundingClientRect().top??Infinity)-${card('장소')}?.getBoundingClientRect().bottom`,
  );
  if (!(gap >= 0 && gap <= 12)) problems.push(`휴대폰에서 목록이 누른 값에서 ${gap}px 떨어져 열림`);
  const over = await phone.run(
    "(()=>{const edge=document.querySelector('.chat-status.is-open .chat-status-board').getBoundingClientRect().right;return Math.max(...[...document.querySelectorAll('.chat-status-trail, .chat-status-trail *')].map((item)=>item.getBoundingClientRect().right-edge))})()",
  );
  if (over > 0) problems.push(`휴대폰에서 목록이 상태창 밖으로 ${Math.round(over)}px 나감`);
  writeFileSync(`${folder}status-follow-390-ko.png`, await phone.picture());
  problems.push(
    ...[...tab.errors, ...phone.errors].map(
      (error) => `오류: ${error.split('\n')[0].slice(0, 160)}`,
    ),
  );
  tab.close();
  phone.close();
  return problems;
}
/** One broken line in a chat must not leave the reader with an empty page: they are told, and refreshing brings the chat back. */
async function survive() {
  const tab = await chrome.tab(sizes[2]),
    problems = [],
    path = `/chat/${site.chats.ko.fork}`,
    chat = "!!document.querySelector('.chat-composer textarea')";
  await tab.open(
    site.url + path,
    `localStorage.setItem('iruka-language','ko');localStorage.setItem('signed-in','${site.reader}');
    if(!sessionStorage.getItem('broken')){sessionStorage.setItem('broken','1');const real=window.fetch;window.fetch=async(...asked)=>{const answer=await real(...asked);if(!answer.ok||!answer.url.endsWith('/view'))return answer;const body=await answer.json();(body.data??body).messages[0].content=null;return new Response(JSON.stringify(body),{headers:answer.headers})}}`,
  );
  if (!(await tab.until("document.querySelector('.screen-guard button')", 8000)))
    problems.push('화면이 깨졌는데 안내가 없음');
  else {
    writeFileSync(`${folder}screen-guard-1280-ko.png`, await tab.picture());
    problems.push(...(await check(tab, false)));
    await tab.run("document.querySelector('.screen-guard button').click()");
    if (!(await tab.until(chat, 8000))) problems.push('새로고침해도 대화로 돌아오지 않음');
  }
  tab.close();
  return problems;
}
/** What an older version of the site left in the browser may not fit this one. The reader should not notice. */
async function outdated() {
  const tab = await chrome.tab(sizes[2]),
    problems = [];
  for (const left of ['{"old":true}', '[{"id":"old"}]'])
    for (const path of ['/', '/search']) {
      await tab.open(
        site.url + path,
        `for(const key of ['works','works-only','ranking'])localStorage.setItem('iruka:cache:'+key,'${left}')`,
      );
      if (!(await tab.until(`!document.querySelector('.screen-guard')&&${ready}`, 8000)))
        problems.push(`옛 목록 ${left}이 남아 있으면 ${path}가 열리지 않음`);
    }
  tab.close();
  return problems;
}
/** Chrome's own translation swaps our words for its tags. Reading and writing go on all the same. */
async function translated() {
  const tab = await chrome.tab(sizes[2]),
    problems = [],
    // Like Chrome it goes on while the page is still filling up, and leaves words it already did alone.
    translate = `setInterval(()=>{if(!document.body)return;const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),texts=[];while(walk.nextNode())if(walk.currentNode.data.trim()&&!walk.currentNode.parentElement.closest('font,script,style,textarea'))texts.push(walk.currentNode);for(const text of texts){const word=document.createElement('font');word.textContent=text.data;text.replaceWith(word)}},15)`,
    write = (field, text) =>
      `(()=>{const field=document.querySelector('${field}');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,'${text}');field.dispatchEvent(new Event('input',{bubbles:true}))})()`;
  for (const [path, field, send] of [
    [`/works/${site.chats.ko.work}`, '.work-comment-form textarea'],
    [`/chat/${site.chats.ko.old}`, '.chat-composer textarea', '.chat-send'],
  ]) {
    await visit(tab, { path, language: 'ko', before: translate });
    if (!(await tab.until(`document.querySelector('${field}')`, 3000))) {
      problems.push(`번역하면 ${path.split('/')[1]} 화면이 깨짐`);
      continue;
    }
    if (!(await tab.run("!!document.querySelector('#main font')"))) problems.push('번역되지 않음');
    await tab.run(write(field, '번역된 화면에서 쓴 말'));
    await wait(150);
    // A comment is only written: posting one would make the next check wait for its turn.
    if (send) await tab.run(`document.querySelector('${send}')?.click()`);
    const kept = send
      ? "document.querySelector('.chat-messages')?.innerText.includes('번역된 화면에서 쓴 말')"
      : `document.querySelector('${field}')?.value==='번역된 화면에서 쓴 말'`;
    if (!(await tab.until(kept, 4000)))
      problems.push(`번역된 ${path.split('/')[1]} 화면에서 쓴 말이 사라짐`);
    await wait(500);
    problems.push(...tab.errors.map((error) => `오류: ${error.split('\n')[0].slice(0, 160)}`));
  }
  tab.close();
  return problems;
}
/** The page arrives and the app does not. That used to stay white for good. */
async function noApp() {
  const tab = await chrome.tab(sizes[2]),
    problems = [];
  await tab.block(['*/assets/app-main-*.js']);
  await tab.open(site.url, '');
  if (
    !(await tab.until(
      "(()=>{const link=document.querySelector('.boot a');return link&&getComputedStyle(link).visibility==='visible'&&document.querySelector('.boot').innerText.includes('불러오지 못했어요')})()",
      5000,
    ))
  )
    problems.push('앱을 받지 못했는데 안내가 없음');
  writeFileSync(`${folder}no-app-1280-ko.png`, await tab.picture());
  await tab.block([]);
  await tab.run("document.querySelector('.boot a')?.click()");
  if (!(await tab.until(ready, 8000))) problems.push('새로고침해도 홈이 열리지 않음');
  tab.close();
  return problems;
}
/** The author looks at a published story and clears a draft. Only the draft goes, and it stays gone after a reload. */
async function clearDraft() {
  const tab = await chrome.tab(sizes[1]),
    problems = [],
    card = (title) =>
      `[...document.querySelectorAll('.studio-work')].find((item)=>item.innerText.includes(${JSON.stringify(title)}))`,
    cards = () => tab.run("document.querySelectorAll('.studio-work').length");
  await visit(tab, { path: '/studio', language: 'ko' });
  await tab.until(card(draftTitle), 4000);
  const before = await cards();
  if (
    !(await tab.run(
      `[...document.querySelectorAll('.studio-work')].every((item)=>!!item.querySelector('a[href^="/works/"]')!==!!item.querySelector('.studio-work-delete'))&&!!document.querySelector('.studio-work a[href^="/works/"]')`,
    ))
  )
    problems.push('발행한 작품에는 보기, 초안에는 삭제만 있어야 함');
  if (
    (await tab.run(
      "new Set([...document.querySelectorAll('.studio-work-actions > *')].map((item)=>{const style=getComputedStyle(item);return [style.fontSize,style.fontWeight,style.color].join()})).size",
    )) !== 1
  )
    problems.push('카드의 버튼과 링크 글자 모양이 서로 다름');
  await tab.run(`${card(draftTitle)}?.querySelector('.studio-work-delete')?.click()`);
  if (!(await tab.until("document.querySelector('dialog[open] .ui-button--danger')", 2000)))
    problems.push('삭제하기 전에 묻지 않음');
  else {
    await tab.run("document.querySelector('dialog[open] .ui-button--danger').click()");
    if (!(await tab.until(`!${card(draftTitle)}&&!document.querySelector('dialog[open]')`, 4000)))
      problems.push('지운 초안이 목록에 남음');
    await visit(tab, { path: '/studio', language: 'ko' });
    await tab.until("document.querySelector('.studio-work')", 4000);
    if ((await tab.run(`!!${card(draftTitle)}`)) || (await cards()) !== before - 1)
      problems.push('다시 열면 목록이 다름');
  }
  problems.push(...tab.errors.map((error) => `오류: ${error.split('\n')[0].slice(0, 160)}`));
  tab.close();
  return problems;
}
/** What is pressed answers under the finger: the same 2px whatever its size, back when let go, and only the color when the reader asked for less motion. */
async function answerPress() {
  const tab = await chrome.tab(sizes[1]),
    problems = [],
    look = (selector) =>
      tab.run(
        `(()=>{const item=document.querySelector(${JSON.stringify(selector)}),style=getComputedStyle(item),box=item.getBoundingClientRect();return {tall:item.offsetHeight,wide:item.offsetWidth,lost:item.offsetHeight-box.height,color:style.filter+style.backgroundColor}})()`,
      );
  for (const [path, selectors] of [
    ['/', ['.home-tags a', '.home-masthead a', '.shelf-card', '.reader-notice-bell']],
    [`/works/${site.chats.ko.work}`, ['.work-start-action .ui-button', '.work-section-nav a']],
  ]) {
    await visit(tab, { path, language: 'ko' });
    for (const selector of selectors)
      for (const moving of [true, false]) {
        await tab.move(moving);
        await tab.run(
          `document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center',behavior:'instant'})`,
        );
        // The page must not leave when the press ends.
        await tab.run("window.addEventListener('click',(event)=>event.preventDefault(),true)");
        const before = await look(selector);
        await tab.hold(selector, true);
        const held = await look(selector),
          base = Math.max(before.tall, before.wide / 4, 24),
          due = moving ? (2 / base) * before.tall : 0;
        if (Math.abs(held.lost - due) > 0.3)
          problems.push(
            `누르면 ${due.toFixed(1)}px 줄어야 하는데 ${held.lost.toFixed(1)}px: ${selector}`,
          );
        if (held.color === before.color) problems.push(`눌러도 색이 그대로: ${selector}`);
        await tab.hold(selector, false);
        const after = await look(selector);
        if (after.lost > 0.1) problems.push(`손을 떼도 줄어든 채 남음: ${selector}`);
      }
  }
  problems.push(...tab.errors.map((error) => `오류: ${error.split('\n')[0].slice(0, 160)}`));
  tab.close();
  return problems;
}
/** The song of a story: silent until the reader presses, heard after that, and silent again on the next press. */
async function playMusic() {
  const tab = await chrome.tab(sizes[1]),
    problems = [],
    press = "document.querySelector('.music-button').click()",
    playing = 'window.songs.some((song)=>!song.paused&&song.currentTime>0)';
  await visit(tab, {
    path: `/chat/${site.chats.ko.fresh}`,
    language: 'ko',
    before:
      'window.songs=[];const Song=window.Audio;window.Audio=function(url){const song=new Song(url);window.songs.push(song);return song}',
  });
  if (await tab.run('window.songs.length>0')) problems.push('누르기 전에 음악을 받음');
  await tab.run(press);
  if (!(await tab.until(playing, 4000))) problems.push('눌러도 음악이 나오지 않음');
  await tab.run(press);
  if (!(await tab.until(`!(${playing})`, 1000))) problems.push('다시 눌러도 음악이 멈추지 않음');
  problems.push(...tab.errors.map((error) => `오류: ${error.split('\n')[0].slice(0, 160)}`));
  tab.close();
  return problems;
}
/** Picks a model with the keys alone, inside a dialog and inside the chat, and takes back a comment. */
async function pickFromLists() {
  const tab = await chrome.tab(sizes[2]),
    problems = [],
    open = "document.querySelector('.ui-select-list')",
    active = "document.querySelector('.ui-select-list [data-active]')?.innerText??''",
    said = (scope) => `[...document.querySelectorAll('${scope} .ui-select')].at(-1).innerText`,
    expect = async (truth, problem) => {
      if (!(await tab.until(truth, 2000))) problems.push(problem);
    };
  await visit(tab, {
    path: `/works/${site.chats.ko.work}`,
    press: '.work-start-action button:last-of-type',
    language: 'ko',
  });
  await tab.until("document.querySelectorAll('dialog[open] .ui-select').length===2", 3000);
  await tab.run("[...document.querySelectorAll('dialog[open] .ui-select')].at(-1).focus()");
  await tab.key('ArrowDown');
  await expect(open, '아래 화살표로 목록이 열리지 않음');
  await tab.key('ArrowDown');
  await expect(`(${active}).includes('Claude Opus')`, '화살표로 다음 모델에 가지 않음');
  await tab.key('End');
  await expect(`(${active}).includes('GPT mini')`, 'End가 마지막 모델로 가지 않음');
  await tab.key('ArrowDown');
  await expect(`(${active}).includes('GPT mini')`, '준비 중인 모델에 멈춤');
  await tab.key('Escape');
  await expect(`!${open}&&document.querySelector('dialog[open]')`, 'Esc가 창까지 닫음');
  await tab.key('ArrowDown');
  await tab.key('End');
  await tab.key('Enter');
  await expect(`!${open}&&${said('dialog[open]')}.includes('GPT mini')`, 'Enter로 골라지지 않음');
  await visit(tab, {
    path: `/chat/${site.chats.ko.fork}`,
    press: '.chat-header button[aria-expanded]',
    then: '.chat-settings .ui-select',
    language: 'ko',
  });
  const option = (word) =>
    `[...document.querySelectorAll('.ui-select-list [role="option"]')].find((item)=>item.innerText.includes('${word}'))`;
  await tab.run(`${option('Gemini Flash')}?.click()`);
  await expect(open, '준비 중인 모델이 골라짐');
  await tab.run(`${option('Claude Opus')}?.click()`);
  await expect(
    `!${open}&&document.querySelector('.chat-settings .ui-select').innerText.includes('Claude Opus')&&Object.keys(localStorage).some((key)=>key.includes('chat-model')&&localStorage[key]==='deep')`,
    '대화 설정에서 고른 모델이 남지 않음',
  );
  await tab.run("document.querySelector('.chat-settings .ui-select').click()");
  await tab.until(open, 1000);
  await tab.run(
    "document.querySelector('.chat-settings h2').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))",
  );
  await expect(`!${open}&&document.querySelector('.chat-settings')`, '밖을 눌러도 닫히지 않음');
  await visit(tab, {
    path: `/search?q=${encodeURIComponent('궁')}&endings=1`,
    press: '.discovery-filters .ui-select',
    language: 'ko',
  });
  await tab.run(`${option('스토리')}?.click()`);
  await expect(
    "(()=>{const found=new URLSearchParams(location.search);return found.get('mode')==='story'&&found.get('q')==='궁'&&found.get('endings')==='1'&&document.querySelector('.discovery-filters .ui-select').innerText.includes('스토리')})()",
    '작품 유형을 고르면 다른 검색 조건이 사라짐',
  );
  // The trial is announced only while the server gives one out.
  await visit(tab, {
    path: '/',
    out: true,
    language: 'ko',
    before:
      "{const real=window.fetch;window.fetch=(to,init)=>String(to.url??to).includes('/api/guest')?Promise.resolve(new Response(JSON.stringify({data:{available:false,turns:0}}),{headers:{'content-type':'application/json'}})):real(to,init)}",
  });
  await expect(
    "/AI/.test(document.querySelector('.home-lead')?.innerText)&&!document.querySelector('.home-lead').innerText.includes('로그인 없이')",
    '체험이 꺼져 있는데 로그인 없이 된다고 말함',
  );
  await tab.run("document.querySelector('.language-picker button')?.click()");
  await expect(
    `${open}&&[...document.querySelectorAll('.ui-select-list [role="option"]')].map((item)=>item.innerText.trim()).join()==='한국어,English'`,
    '언어 목록에 두 언어가 제 이름으로 나오지 않음',
  );
  writeFileSync(`${folder}language-1280-ko.png`, await tab.picture());
  await tab.run(`${option('English')}?.click()`);
  await expect(
    "document.documentElement.lang==='en'&&document.querySelector('.home-intro')",
    '목록에서 영어를 골라도 화면이 바뀌지 않음',
  );
  await visit(tab, { path: `/works/${site.chats.ko.work}`, language: 'ko' });
  await tab.until("document.querySelector('.work-comment-form textarea')", 3000);
  await tab.run(
    "(()=>{const field=document.querySelector('.work-comment-form textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,'지울 댓글');field.dispatchEvent(new Event('input',{bubbles:true}))})()",
  );
  await wait(100);
  await tab.run("document.querySelector('.work-comment-form button').click()");
  const mine = "document.querySelector('.work-comment-list button')";
  await expect(mine, '댓글이 올라가지 않음');
  await tab.run(`${mine}?.click()`);
  await expect(
    "document.querySelector('dialog[open] .ui-confirm')",
    '댓글을 지우기 전에 묻지 않음',
  );
  if (
    await tab.run(
      "getComputedStyle(document.querySelector('dialog[open] h2'),'::before').content!=='none'",
    )
  )
    problems.push('확인 창의 제목이 뒤 화면의 모양을 따라감');
  writeFileSync(`${folder}work-comment-1280-ko.png`, await tab.picture());
  await tab.run("document.querySelector('dialog[open] .ui-confirm .ui-button--danger')?.click()");
  await expect(`!${mine}&&!document.querySelector('dialog[open]')`, '지운 댓글이 남음');
  problems.push(...tab.errors.map((error) => `오류: ${error.split('\n')[0].slice(0, 160)}`));
  tab.close();
  return problems;
}
/** The row of parts on a story page says where the reader is, keeps that part in view, and shows how much of the row is out of sight. */
async function followParts() {
  const problems = [],
    here = "document.querySelector('.work-section-nav [aria-current]')",
    now = `${here}?.getAttribute('href')??''`;
  for (const size of [sizes[1], sizes[2]]) {
    const tab = await chrome.tab(size),
      say = (problem) => problems.push(`${size.width}: ${problem}`);
    await visit(tab, { path: `/works/${site.chats.ko.work}`, language: 'ko' });
    const parts = await tab.run(
      "[...document.querySelectorAll('.work-section-nav a')].map((item)=>item.getAttribute('href'))",
    );
    if ((await tab.run(now)) !== parts[0]) say('처음에 첫 탭이 표시되지 않음');
    for (const part of parts) {
      await tab.run(`document.querySelector('.work-section-nav a[href="${part}"]').click()`);
      if (!(await tab.until(`(${now})==='${part}'`, 2000))) say(`눌러도 표시가 안 옮겨감: ${part}`);
      const seen = `(()=>{const item=${here}?.getBoundingClientRect(),row=document.querySelector('.work-section-nav').getBoundingClientRect();return !!item&&item.left>=row.left-1&&item.right<=row.right+1})()`;
      if (!(await tab.until(seen, 2000))) say(`표시된 탭이 줄 밖에 있음: ${part}`);
    }
    if (size.touch) {
      // Read down with a finger: the mark follows, one part after another and never back.
      await tab.run("window.scrollTo(0,0);window.dispatchEvent(new Event('touchmove'))");
      const passed = [];
      for (let y = 0; y < 60; y++) {
        await tab.run(`window.scrollTo(0,${y * 250})`);
        await wait(30);
        const part = await tab.run(now);
        if (part !== passed.at(-1)) passed.push(part);
      }
      const order = passed.map((part) => parts.indexOf(part));
      if (passed.length < parts.length - 2 || order.some((at, i) => i && at < order[i - 1]))
        say(`내려 읽어도 표시가 차례로 따라오지 않음: ${passed.join(' ')}`);
      const thumb =
        "(()=>{const bar=document.querySelector('.work-section-bar');if(!bar||!bar.checkVisibility())return null;const box=bar.getBoundingClientRect(),inner=bar.firstElementChild.getBoundingClientRect();return [(inner.left-box.left)/box.width,inner.width/box.width]})()";
      await tab.run("document.querySelector('.work-section-nav').scrollLeft=0");
      await wait(100);
      const start = await tab.run(thumb);
      await tab.run("document.querySelector('.work-section-nav').scrollLeft=9999");
      await wait(100);
      const end = await tab.run(thumb);
      if (!start || start[0] > 0.02 || start[1] > 0.95) say('줄이 이어진다는 막대가 없음');
      else if (!end || Math.abs(end[0] + end[1] - 1) > 0.02) say('막대가 줄을 따라가지 않음');
    } else if (await tab.run("!!document.querySelector('.work-section-bar')?.checkVisibility()"))
      say('다 보이는데 막대가 있음');
    problems.push(...tab.errors.map((error) => `오류: ${error.split('\n')[0].slice(0, 160)}`));
    tab.close();
  }
  return problems;
}
/** After the language is changed the stories follow it too, wherever that edition exists; what exists in Korean only says so. */
async function readInOneLanguage() {
  const problems = [],
    editions = { ko: '달 없는 궁', en: 'The Moonless Palace' };
  for (const [language, other] of [
    ['ko', 'en'],
    ['en', 'ko'],
  ]) {
    const tab = await chrome.tab(sizes[2]),
      say = (problem) => problems.push(`${language}: ${problem}`),
      foreign = language === 'en' ? '/[가-힣]/' : '/^[^가-힣]+$/';
    await visit(tab, { path: `/works/${site.chats[other].work}`, language });
    if (
      !(await tab.until(
        `document.querySelector('.work-overview h1')?.innerText==='${editions[language]}'`,
        4000,
      ))
    )
      say('다른 언어판의 작품 페이지가 그대로 열림');
    else if (!(await tab.run(`location.pathname==='/works/${site.chats[language].work}'`)))
      say('작품은 바뀌었는데 주소가 그대로임');
    for (const path of [
      '/',
      '/search',
      '/ranking',
      '/tags/Iruka%20ONLY',
      `/tags/${encodeURIComponent('미스터리')}`,
    ]) {
      await visit(tab, { path, language });
      await wait(300);
      const shown = await tab.run('document.querySelector("#main").innerText');
      if (shown.includes(editions[other])) say(`두 언어판이 섞임: ${decodeURIComponent(path)}`);
      const unmarked = await tab.run(
        `[...document.querySelectorAll('.reader-work')].filter((card)=>${foreign}.test(card.querySelector('h3').innerText)&&!card.querySelector('.work-language')).length`,
      );
      if (unmarked)
        say(`다른 언어인데 표시가 없는 작품 ${unmarked}편: ${decodeURIComponent(path)}`);
    }
    await visit(tab, { path: '/', language });
    const banner = await tab.run(
      `[...document.querySelectorAll('.home-masthead-title')].filter((item)=>${foreign}.test(item.innerText)).length`,
    );
    if (banner) say(`홈 배너에 다른 언어 작품 ${banner}편`);
    if (
      await tab.run(
        `document.querySelector('.reader-chat-list')?.innerText.includes('${editions[other]}')`,
      )
    )
      say('이어하기에 다른 언어의 대화가 섞임');
    problems.push(...tab.errors.map((error) => `오류: ${error.split('\n')[0].slice(0, 160)}`));
    tab.close();
  }
  return problems;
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
  for (const [name, run] of [
    ['chat-change', changeLines],
    ['chat-status', followStatus],
    ['screen-guard', survive],
    ['guard-outdated', outdated],
    ['guard-translated', translated],
    ['guard-no-app', noApp],
    ['studio-clear', clearDraft],
    ['chat-music', playMusic],
    ['pick-model', pickFromLists],
    ['press', answerPress],
    ['work-parts', followParts],
    ['one-language', readInOneLanguage],
  ].filter(([name]) => name.includes(only))) {
    total++;
    const problems = await run();
    if (problems.length) failed++;
    for (const problem of problems) found.set(`${name}\t${problem}`, ['390/ko']);
  }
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
