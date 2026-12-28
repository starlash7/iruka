/** Runs inside the page and returns what is wrong with it, in words a person can act on. Must not use anything outside itself.
 * `within`: an opened panel covers the page behind it on purpose, so only the panel's own controls are pressed. */
export async function findProblems(touch, within) {
  const problems = [],
    visible = (element) =>
      element.checkVisibility({
        contentVisibilityAuto: true,
        opacityProperty: true,
        visibilityProperty: true,
      }) && !element.closest('[aria-hidden="true"],[inert]');
  const name = (element) => {
    const label = (
        element.getAttribute('aria-label') ||
        element.innerText ||
        element.getAttribute('placeholder') ||
        element.getAttribute('name') ||
        ''
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40),
      kind = typeof element.className === 'string' && element.className.split(' ')[0];
    return `${element.tagName.toLowerCase()}${kind ? `.${kind}` : ''} "${label}"`;
  };
  // A phone zooms out to fit what overflows and innerWidth grows with it; the width of the root element stays put.
  const width = document.documentElement.clientWidth,
    wide = document.documentElement.scrollWidth - width;
  if (wide > 0) problems.push(`페이지가 가로로 ${wide}px 넘침`);
  // Some layouts clip what sticks out, so the page itself does not get wider. Only a row the reader can swipe may reach past the edge.
  const swipes = (element) => {
    for (let parent = element; parent && parent !== document.body; parent = parent.parentElement)
      if (['auto', 'scroll'].includes(getComputedStyle(parent).overflowX)) return true;
    return false;
  };
  const outside = [...document.body.querySelectorAll('*')].filter((element) => {
    const box = element.getBoundingClientRect();
    return (
      box.width > 1 &&
      (box.right > width + 1 || box.left < -1) &&
      (element.matches('button,a,input,textarea,select,img') ||
        [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim())) &&
      visible(element) &&
      !element.closest('.skip-link') &&
      !swipes(element)
    );
  });
  for (const element of outside) problems.push(`화면 밖으로 넘침: ${name(element)}`);
  for (const element of document.querySelectorAll(
    'button,a,h1,h2,h3,p,label,summary,span,strong,dt,dd',
  )) {
    if (
      !visible(element) ||
      ![...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim())
    )
      continue;
    const style = getComputedStyle(element);
    if (
      ['hidden', 'clip'].includes(style.overflowX) &&
      style.textOverflow !== 'ellipsis' &&
      element.clientWidth > 1 &&
      element.scrollWidth > element.clientWidth + 1 &&
      style.webkitLineClamp === 'none'
    )
      problems.push(`글이 잘림: ${name(element)}`);
  }
  for (const field of document.querySelectorAll('textarea[placeholder]'))
    if (visible(field) && !field.value) {
      const height = field.clientHeight;
      field.value = field.placeholder;
      const needed = field.scrollHeight;
      field.value = '';
      if (needed > height + 2) problems.push(`안내 문구가 잘림: "${field.placeholder}"`);
    }
  // An iPhone zooms the whole page in when a field with smaller text is pressed, and does not zoom back out.
  if (touch)
    for (const field of document.querySelectorAll('input,textarea,select')) {
      const size = parseFloat(getComputedStyle(field).fontSize);
      if (
        visible(field) &&
        size < 16 &&
        !['checkbox', 'radio', 'file', 'range'].includes(field.type)
      )
        problems.push(`글자가 ${size}px라 누르면 아이폰이 화면을 키움: ${name(field)}`);
    }
  for (const image of document.images)
    if (visible(image) && image.complete && !image.naturalWidth)
      problems.push(`그림이 안 나옴: ${image.getAttribute('src')?.slice(0, 80)}`);
  // One role, one look (design.md): a button has one of three sizes, a row of choices is chips, and tabs sit on one track.
  const root = getComputedStyle(document.documentElement),
    probe = document.createElement('i'),
    paint = (role) => {
      document.body.append(probe);
      probe.style.color = root.getPropertyValue(`--${role}`);
      const { color } = getComputedStyle(probe);
      probe.remove();
      return color;
    },
    [accent, surface, fill, picked, pickedInk, muted, edge] = [
      'accent',
      'surface',
      'fill',
      'accent-fill',
      'accent-ink',
      'muted',
      'line-strong',
    ].map(paint);
  const look = (element) => {
      const style = getComputedStyle(element);
      return {
        size: `${style.minHeight}/${style.fontSize}/${style.fontWeight}`,
        back: style.backgroundColor,
        color: style.color,
        round: parseFloat(style.borderTopLeftRadius) >= 18,
      };
    },
    sizes = [`${touch ? 44 : 36}px/13px/600`, '44px/14px/600', '48px/16px/600'];
  for (const element of document.querySelectorAll('.ui-button'))
    if (visible(element) && element.innerText.trim() && !element.matches('.ui-button--icon')) {
      const { size, round } = look(element);
      if (!sizes.includes(size) || !round)
        problems.push(`정해 둔 버튼 크기가 아님(${size}): ${name(element)}`);
    }
  for (const element of document.querySelectorAll('button,a,a span'))
    if (
      visible(element) &&
      element.innerText.trim() &&
      element.offsetHeight >= 28 &&
      element.offsetWidth >= 56 &&
      look(element).back === accent &&
      !element.matches('.ui-button')
    )
      problems.push(`공용 버튼이 아닌데 버튼처럼 생김: ${name(element)}`);
  for (const element of document.querySelectorAll('[aria-pressed],.reader-chips > *')) {
    const row = element.parentElement;
    if (
      !visible(element) ||
      !element.innerText.trim() ||
      !element.matches('a,button') ||
      element.querySelector('img') ||
      row.closest('.work-overview') ||
      (!row.matches('.reader-chips') && row.querySelectorAll(':scope > [aria-pressed]').length < 2)
    )
      continue;
    const chosen = element.matches('[aria-pressed="true"],[aria-current],.is-selected'),
      { size, back, color, round } = look(element);
    if (
      size !== `${touch ? 44 : 36}px/13px/500` ||
      !round ||
      back !== (chosen ? picked : surface) ||
      (!element.disabled && color !== (chosen ? pickedInk : muted))
    )
      problems.push(`고르는 칩의 모양이 다름(${size}): ${name(element)}`);
  }
  // Something to type or pick in is one box, wherever it is. A field inside a bigger box (search, composer) wears none of its own.
  for (const field of document.querySelectorAll('input,textarea,.ui-select')) {
    if (
      !visible(field) ||
      ['checkbox', 'radio', 'file', 'range'].includes(field.type) ||
      field.matches('.ui-select--chip')
    )
      continue;
    const frame = field.closest('.ui-input-box'),
      box = getComputedStyle(frame ?? field),
      own = getComputedStyle(field),
      round = parseFloat(box.borderTopLeftRadius);
    if (
      `${box.borderTopWidth} ${box.borderTopStyle}` !== '1px solid' ||
      (!(frame ?? field).matches(':focus,:focus-within') && box.borderTopColor !== edge) ||
      ![surface, ...(field.disabled ? [fill] : [])].includes(box.backgroundColor) ||
      round !== (frame ? 22 : 12) ||
      (frame && own.borderTopWidth !== '0px') ||
      (!frame && field.offsetHeight < 48) ||
      own.fontSize !== (touch || field.closest('.chat-composer') ? '16px' : '14px')
    )
      problems.push(`입력칸의 모양이 다름(${round}px, ${own.fontSize}): ${name(field)}`);
  }
  // An open list floats over the page, all of it on the screen, with what is picked marked.
  for (const list of document.querySelectorAll('.ui-select-list')) {
    const box = list.getBoundingClientRect(),
      style = getComputedStyle(list),
      mark = list.querySelector('[aria-selected="true"] > svg:last-child');
    if (box.left < 8 || box.right > width - 8 || box.top < 8 || box.bottom > innerHeight - 8)
      problems.push('펼친 목록이 화면 밖으로 나감');
    if (style.backgroundColor !== surface || style.boxShadow === 'none')
      problems.push('펼친 목록의 모양이 다름');
    if (mark && getComputedStyle(mark).visibility !== 'visible')
      problems.push('고른 것에 표시가 없음');
    if (
      touch &&
      [...list.querySelectorAll('[role="option"]')].some((option) => option.offsetHeight < 44)
    )
      problems.push('펼친 목록의 터치 영역이 작음');
  }
  // Korean breaks between words, never inside one, and every word stands out enough from what it is written on (SEED: Lc 60).
  const flat = (color) => (color.match(/[\d.]+/g) ?? []).map(Number),
    light = ([red, green, blue]) => {
      const sum =
        0.2126729 * (red / 255) ** 2.4 +
        0.7151522 * (green / 255) ** 2.4 +
        0.072175 * (blue / 255) ** 2.4;
      return sum > 0.022 ? sum : sum + (0.022 - sum) ** 1.414;
    },
    // APCA 0.1.9, the measure the guide uses.
    contrast = (words, ground) => {
      const [ink, back] = [light(words), light(ground)],
        gap =
          back > ink
            ? (back ** 0.56 - ink ** 0.57) * 1.14 - 0.027
            : (ink ** 0.62 - back ** 0.65) * 1.14 - 0.027;
      return Math.max(0, gap * 100);
    },
    ground = (element) => {
      for (let parent = element; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent),
          color = flat(style.backgroundColor);
        // On a picture the ground differs from spot to spot, so that is looked at in the pictures.
        if (
          style.backgroundImage !== 'none' ||
          (color.length === 4 && color[3] > 0) ||
          parent.matches('.reader--chat,.work-hero,[class*="card-cover"],[class*="masthead"]') ||
          [...parent.children].some(
            (item) =>
              item.tagName === 'IMG' &&
              !item.contains(element) &&
              getComputedStyle(item).position === 'absolute',
          )
        )
          return null;
        if (color.length === 3) return color;
      }
      return null;
    },
    texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const element = node.parentElement;
    if (
      !node.data.trim() ||
      element.closest('script,style,.home-sr-only,.reader-cover-fallback') ||
      !visible(element)
    )
      continue;
    // A line may turn after a slash or a middle dot, as in "신뢰·평판".
    for (const { 0: word, index } of node.data.matchAll(/[^\s/·]+/g)) {
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + word.length);
      const parts = [...range.getClientRects()].filter((box) => box.width > 1),
        lines = new Set(parts.map((box) => Math.round(box.top)));
      if (lines.size < 2) continue;
      // A word wider than its box has to turn somewhere.
      let block = element;
      while (getComputedStyle(block).display === 'inline') block = block.parentElement;
      const style = getComputedStyle(block),
        room = block.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      if (parts.reduce((sum, box) => sum + box.width, 0) < room)
        problems.push(`낱말이 두 줄로 잘림: "${word}" ${name(element).split(' ')[0]}`);
    }
    if (element.closest(':disabled,[aria-disabled="true"]')) continue;
    const back = ground(element),
      ink = flat(getComputedStyle(element).color);
    if (back && ink.length === 3 && contrast(ink, back) < 60)
      problems.push(
        `글이 흐려 읽기 어려움(Lc ${Math.round(contrast(ink, back))}): "${node.data.trim().slice(0, 20)}"`,
      );
  }
  // On a phone a window comes up from the bottom, within reach of the thumb. Only a question stands in the middle.
  const asks = document.querySelector('dialog[open] .ui-confirm');
  if (width <= 600)
    for (const sheet of document.querySelectorAll('dialog[open],.chat-settings')) {
      if (!visible(sheet) || sheet.querySelector('.ui-confirm')) continue;
      const box = sheet.getBoundingClientRect();
      if (Math.abs(box.bottom - innerHeight) > 1 || box.left > 1 || box.right < width - 1)
        problems.push('휴대폰에서 창이 아래에 붙지 않음');
      if (box.height > innerHeight * 0.9 + 1)
        problems.push('아래에서 올라온 창이 화면의 90%를 넘음');
      if (!sheet.querySelector(`button[aria-label]`))
        problems.push('아래에서 올라온 창에 닫기가 없음');
    }
  // One line of words needs one line of height, and the close button stands on the line of the title.
  for (const item of document.querySelectorAll(
    'dialog[open] :is(input,.ui-select,.ui-button),.chat-settings :is(input,.ui-select,.ui-button)',
  ))
    if (visible(item) && item.offsetHeight > 80)
      problems.push(`창 안의 칸이나 버튼이 늘어남(${item.offsetHeight}px): ${name(item)}`);
  for (const head of document.querySelectorAll('.ui-modal-header')) {
    const [title, close] = [head.querySelector('h2'), head.querySelector('button')];
    if (!title || !close || !visible(close)) continue;
    const range = document.createRange();
    range.selectNodeContents(title);
    const line = range.getClientRects()[0],
      box = close.getBoundingClientRect(),
      off = Math.round(box.top + box.height / 2 - (line.top + line.height / 2));
    if (Math.abs(off) > 2) problems.push(`닫기 버튼이 제목 줄과 어긋남(${off}px)`);
  }
  if (asks) {
    const last = [...asks.querySelectorAll('.ui-button')].at(-1);
    if (getComputedStyle(last).backgroundColor !== paint('danger'))
      problems.push(`지우는 버튼이 다른 버튼과 구별되지 않음: ${name(last)}`);
  }
  // The start button and the menu under it are one block: no line of the story shows between them.
  const start = document.querySelector('.work-start-action'),
    under = document.querySelector('.reader-mobile-nav');
  if (start && under && visible(under) && getComputedStyle(start).position === 'fixed') {
    const gap = under.getBoundingClientRect().top - start.getBoundingClientRect().bottom;
    if (gap > 0.1 || gap < -2)
      problems.push(`시작 버튼과 아래 메뉴 사이로 글이 보임(${Math.round(gap)}px)`);
  }
  // At the end of the page the wave stands on the menu, with no empty band under it.
  const foot = document.querySelector('.site-footer');
  if (foot && under && visible(under)) {
    const spare =
        document.documentElement.scrollHeight - scrollY - foot.getBoundingClientRect().bottom,
      need = under.offsetHeight + (start ? start.offsetHeight : 0);
    if (Math.abs(spare - need) > 4)
      problems.push(`페이지 끝과 아래 메뉴 사이가 비거나 겹침(${Math.round(spare - need)}px)`);
  }
  // On a computer the search on top, the page and the footer share one left edge, however wide the screen.
  const page = document.querySelector('.reader-content');
  if (width > 1000 && page && foot && !page.querySelector('.login-panel,.login-card')) {
    const inside = (element, side) =>
        element.getBoundingClientRect()[side] +
        parseFloat(getComputedStyle(element)[side === 'left' ? 'paddingLeft' : 'paddingRight']) *
          (side === 'left' ? 1 : -1),
      top = document.querySelector('.reader-top');
    for (const side of ['left', 'right']) {
      const edges = [top, page, foot].map((element) => Math.round(inside(element, side)));
      if (Math.max(...edges) - Math.min(...edges) > 1)
        problems.push(
          `머리, 본문, 푸터의 ${side === 'left' ? '왼쪽' : '오른쪽'} 선이 다름(${edges.join(', ')})`,
        );
    }
    if (edgesOff(document.querySelector('.work-main'), document.querySelector('.work-aside')))
      problems.push('작품 화면의 오른쪽이 비어 있음');
    // A row of covers shows whole covers; the arrow says there is more.
    for (const row of document.querySelectorAll('.home-shelf [aria-roledescription="carousel"]')) {
      const { right } = row.getBoundingClientRect();
      if (
        [...row.querySelectorAll('.shelf-card,.feature-card')].some((card) => {
          const box = card.getBoundingClientRect();
          return box.left < right - 1 && box.right > right + 1;
        })
      )
        problems.push(`줄 끝의 표지가 잘림: ${row.getAttribute('aria-label')}`);
      // Few works get larger cards, so the row is not left half empty.
      const cards = [...row.querySelectorAll('.shelf-card,.feature-card,.shelf-spotlight-card')];
      if (cards.at(-1)?.getBoundingClientRect().right < right - 60)
        problems.push(`줄의 오른쪽이 비어 있음: ${row.getAttribute('aria-label')}`);
    }
  }
  // Cards in one list keep apart: a minimum height with a fixed shape once made endings lie on each other.
  for (const list of document.querySelectorAll('.work-endings,.work-cast,.reader-work-grid')) {
    const boxes = [...list.children].map((item) => item.getBoundingClientRect());
    if (
      boxes.some(
        (box, i) => i && box.top < boxes[i - 1].bottom - 1 && box.left < boxes[i - 1].right - 1,
      )
    )
      problems.push(`카드끼리 겹침: ${list.className}`);
  }
  // On a computer a box for long writing shows a few lines of it, not one and a half.
  if (width > 1000)
    for (const box of document.querySelectorAll('.studio-editor .ui-field textarea'))
      if (visible(box) && box.clientHeight < 120)
        problems.push(`긴 글 칸이 낮음(${box.clientHeight}px): ${name(box)}`);
  // An ending's badge never lies on its name.
  for (const ending of document.querySelectorAll('.work-endings li')) {
    const badge = ending.querySelector(':scope > svg')?.getBoundingClientRect();
    if (!badge) continue;
    for (const text of ending.querySelectorAll('span,strong')) {
      const range = document.createRange();
      range.selectNodeContents(text);
      const words = range.getBoundingClientRect();
      if (words.right > badge.left && words.left < badge.right && words.top < badge.bottom - 1)
        problems.push(`엔딩 이름이 표시에 가려짐: ${text.textContent}`);
    }
  }
  // Someone who is not signed in reads what Iruka is before the first banner; a reader who is, does not need it.
  const home = document.querySelector('.home-discovery');
  if (home) {
    const line = home.querySelector('.home-intro'),
      out = !localStorage.getItem('signed-in');
    if (out !== !!(line && visible(line)))
      problems.push(out ? '처음 온 사람에게 소개 한 줄이 없음' : '로그인한 독자에게 소개가 보임');
    const head = document.querySelector('.reader-top');
    if (
      line &&
      scrollY === 0 &&
      line.getBoundingClientRect().top - head.getBoundingClientRect().bottom < 12
    )
      problems.push('소개가 맨 위 줄에 붙음');
    if (line && line.getBoundingClientRect().height > 60) problems.push('소개가 한 줄이 아님');
    const lead = home.querySelector('.home-lead')?.innerText ?? '';
    if (out && !/\bAI\b/.test(lead)) problems.push('소개가 AI와 나누는 대화라고 말하지 않음');
    if (out && !/로그인 없이|without signing in/.test(lead))
      problems.push('로그인 없이 해 볼 수 있다는 말이 없음');
  }
  // The page's own title already says what the list is.
  if (document.querySelector('.library-heading h2'))
    problems.push('내 대화 화면의 제목이 두 번 나옴');
  // Badges that stand together have one shape.
  const badges = [...document.querySelectorAll('.home-masthead-badge,.work-new-badge,.work-only')];
  if (new Set(badges.map((badge) => getComputedStyle(badge).borderRadius)).size > 1)
    problems.push('배지 모양이 서로 다름');
  function edgesOff(main, aside) {
    return (
      document.querySelector('.work-hero') &&
      (!main ||
        !aside ||
        aside.getBoundingClientRect().left < main.getBoundingClientRect().right ||
        Math.abs(aside.getBoundingClientRect().right - inner(page)) > 1)
    );
  }
  function inner(element) {
    return (
      element.getBoundingClientRect().right - parseFloat(getComputedStyle(element).paddingRight)
    );
  }
  // The words of a badge stand in its middle.
  for (const badge of document.querySelectorAll(
    '.shelf-card-only,.work-only,.work-new-badge,.home-masthead-badge',
  )) {
    if (!visible(badge)) continue;
    const range = document.createRange();
    range.selectNodeContents(badge);
    const words = range.getBoundingClientRect(),
      box = badge.getBoundingClientRect(),
      off = words.top + words.height / 2 - (box.top + box.height / 2);
    if (Math.abs(off) > 1)
      problems.push(`표시 글자가 가운데에서 벗어남(${off.toFixed(1)}px): ${name(badge)}`);
  }
  // Tags start where the text above them starts and stand evenly apart.
  for (const row of document.querySelectorAll('.work-tags,.reader-card-tags')) {
    const tags = [...row.children].filter(visible).map((item) => {
      const range = document.createRange();
      range.selectNodeContents(item);
      return range.getBoundingClientRect();
    });
    if (!tags.length) continue;
    if (Math.abs(tags[0].left - row.getBoundingClientRect().left) > 1)
      problems.push('태그가 위 글보다 안쪽에서 시작함');
    const gaps = tags
      .slice(1)
      .flatMap((box, index) =>
        Math.abs(box.top - tags[index].top) < 2 ? [Math.round(box.left - tags[index].right)] : [],
      );
    if (gaps.length && Math.max(...gaps) - Math.min(...gaps, 20) > 2)
      problems.push(`태그 사이가 고르지 않음(${gaps.join(', ')}px)`);
  }
  // The language is changed at the top of every page, left of the bell, and only there.
  const top = document.querySelector('.reader-top');
  if (top && visible(top)) {
    const change = top.querySelector('.language-picker button'),
      bell = top.querySelector('.reader-notice-bell');
    if (!change || !visible(change)) problems.push('맨 위에 언어 버튼이 없음');
    else if (bell && change.getBoundingClientRect().right > bell.getBoundingClientRect().left + 1)
      problems.push('언어 버튼이 알림 왼쪽에 있지 않음');
    // It has to look like something to press: the language now in use, a line around it and an arrow. A phone keeps the globe only.
    else if (width > 800) {
      const { borderTopWidth, borderTopStyle } = getComputedStyle(change);
      if (parseFloat(borderTopWidth) < 1 || borderTopStyle === 'none')
        problems.push('언어 버튼에 테두리가 없음');
      if (
        change.innerText.trim() !== { ko: '한국어', en: 'English' }[document.documentElement.lang]
      )
        problems.push(`언어 버튼이 지금 언어를 말하지 않음: ${change.innerText.trim()}`);
      if (change.querySelectorAll('svg').length < 2)
        problems.push('언어 버튼에 지구본과 화살표가 없음');
    }
    const last = [...top.querySelectorAll('.reader-top-actions *')].filter(visible),
      gap = width - Math.max(...last.map((item) => item.getBoundingClientRect().right));
    if (gap < 12) problems.push(`맨 위 줄이 화면 끝에 붙음(${Math.round(gap)}px)`);
    if (document.querySelector('.site-footer .language-picker'))
      problems.push('언어 버튼이 맨 아래에도 있음');
  }
  // The story's picture has to be seen through the veil the words stand on, and open the first scene.
  const backdrop = document.querySelector('.chat-backdrop');
  if (backdrop) {
    const veil = getComputedStyle(backdrop, '::after').backgroundImage,
      depth = [...veil.matchAll(/rgba\([^)]*,\s*([\d.]+)\)/g)].map((item) => Number(item[1]));
    if (!depth.length || Math.min(...depth) > 0.4)
      problems.push(`작품 그림이 어두운 막에 가려짐(${Math.min(...depth)})`);
    const scene = document.querySelector('.chat-scene img');
    if (!scene?.naturalWidth || scene.offsetHeight < 150)
      problems.push('대화가 작품 그림으로 시작하지 않음');
    for (const words of document.querySelectorAll('.chat-message .chat-prose')) {
      const sheet = words.closest('.chat-message--assistant .chat-message-content') ?? words,
        alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(getComputedStyle(sheet).backgroundColor)?.[1];
      if (!(Number(alpha) >= 0.6)) {
        problems.push('그림 위의 글에 바탕이 없음');
        break;
      }
    }
  }
  // A reader tells what is said from what is told by its shape: only speech stands in a bubble, story left and mine right.
  if (document.querySelector('.chat-message')) {
    const shown = [...document.querySelectorAll('.chat-message, .chat-suggestions')].filter(
      visible,
    );
    if (shown.some((item) => item.innerText.includes('*')))
      problems.push('지문을 나누는 별표가 글에 그대로 보임');
    const solid = (element) =>
      /^rgb\(/.test(getComputedStyle(element).backgroundColor) ||
      getComputedStyle(element).backgroundImage !== 'none';
    for (const said of document.querySelectorAll('.chat-message .chat-prose'))
      if ([said, said.closest('.chat-message-content')].some((item) => item && solid(item))) {
        problems.push('지문이 대사처럼 말풍선에 들어 있음');
        break;
      }
    const bubbles = [...document.querySelectorAll('.chat-message .chat-bubble')].filter(visible);
    if (!bubbles.length) problems.push('대사에 말풍선이 없음');
    for (const bubble of bubbles) {
      const line = bubble.closest('.chat-message'),
        mine = line.matches('.chat-message--user'),
        box = bubble.getBoundingClientRect(),
        row = document
          .querySelector('.chat-scene, .chat-message--assistant')
          .getBoundingClientRect();
      if (!solid(bubble)) problems.push('대사의 말풍선에 바탕이 없음');
      if (mine ? box.left - row.left < 40 : row.right - box.right < 24)
        problems.push(`말풍선이 줄을 가득 채워 누구 말인지 모름: ${bubble.innerText.slice(0, 20)}`);
      if (!mine && !bubble.closest('.chat-dialogue')?.querySelector('.chat-character'))
        problems.push('대사에 말한 사람의 이름이 없음');
    }
    // What the reader follows from reply to reply: open under the newest one, one line under the others.
    const boards = [...document.querySelectorAll('.chat-message .chat-status')];
    if (boards.length > 1 && boards.slice(0, -1).some((board) => board.offsetHeight > 48))
      problems.push('지난 상태창이 접히지 않음');
    const values = boards.length
      ? [...boards.at(-1).querySelectorAll('.chat-status-words strong')]
      : [];
    if (boards.length && !values.length) problems.push('마지막 상태창이 펼쳐져 있지 않음');
    if (values.some((value) => parseFloat(getComputedStyle(value).fontSize) < 14))
      problems.push('상태창의 값이 이름표만큼 작음');
    const cards = boards.length ? [...boards.at(-1).querySelectorAll('.chat-status-item')] : [];
    if (cards.some((card) => !card.querySelector('.chat-status-picture :is(svg, img)')))
      problems.push('상태창의 값에 그림이 없음');
    if (cards.some((card) => !card.matches('button')))
      problems.push('마지막 상태창의 값을 누를 수 없음');
    if (
      boards.some(
        (board) =>
          board
            .closest('.chat-message')
            .querySelector('.chat-message-tools')
            ?.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING,
      )
    )
      problems.push('버튼이 답변과 상태창 사이에 끼어 있음');
  }
  const saving = [...document.querySelectorAll('.studio-save-bar .ui-button')].filter(visible);
  if (new Set(saving.map((button) => button.offsetTop)).size > 1)
    problems.push('저장과 발행 버튼이 한 줄에 있지 않음');
  for (const track of document.querySelectorAll('[role="tablist"],.work-section-nav')) {
    if (!visible(track)) continue;
    const { back, round } = look(track);
    if (back !== fill || !round) problems.push(`탭 바탕의 모양이 다름: ${name(track)}`);
    const tops = [...track.children].map((tab) => tab.offsetTop);
    if (new Set(tops).size > 1) problems.push(`탭이 여러 줄로 접힘: ${name(track)}`);
    for (const tab of track.querySelectorAll('[role="tab"],a')) {
      const chosen = tab.matches('[aria-selected="true"],[aria-current]'),
        { size, back, round } = look(tab);
      if (
        size !== `${touch ? 44 : 36}px/13px/500` ||
        !round ||
        (chosen ? back !== surface : back !== 'rgba(0, 0, 0, 0)')
      )
        problems.push(`탭의 모양이 다름(${size}): ${name(tab)}`);
    }
  }
  // The arrows of a row come first: going through its cards swipes the row to the end, where the arrow goes away.
  const controls = [
    ...((within && document.querySelector(within)) || document).querySelectorAll(
      'button,a[href],input,select,textarea,summary,[role="button"]',
    ),
  ].sort((a, b) => !!b.closest('[popover]') - !!a.closest('[popover]'));
  for (const element of controls) {
    if (
      !visible(element) ||
      element.disabled ||
      element.closest('.skip-link') ||
      getComputedStyle(element).pointerEvents === 'none'
    )
      continue;
    element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    // A link that wraps has several boxes; its middle can fall between them.
    const middle = () => {
      const box = [...element.getClientRects()].sort(
          (a, b) => b.width * b.height - a.width * a.height,
        )[0],
        x = box.left + box.width / 2,
        y = box.top + box.height / 2;
      return { box, x, y, top: document.elementFromPoint(x, y) };
    };
    // What floats over the page catches up with a scroll a frame or two later, so a miss is looked at again.
    let { box, x, y, top } = middle();
    if (!element.contains(top)) {
      for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
      ({ box, x, y, top } = middle());
    }
    if (box.width < 2 || box.height < 2) continue;
    const label =
      element.closest('label') ??
      (element.id ? document.querySelector(`label[for="${CSS.escape(element.id)}"]`) : null);
    if (!top) problems.push(`화면 밖이라 누를 수 없음: ${name(element)}`);
    else if (!element.contains(top) && !top.contains(element) && !label?.contains(top))
      problems.push(`다른 것에 덮여 누를 수 없음: ${name(element)} ← ${name(top)}`);
    else if (
      top !== element &&
      top.contains(element) &&
      getComputedStyle(element).display !== 'inline' &&
      !label
    )
      problems.push(`뒤에 깔려 누를 수 없음: ${name(element)} ← ${name(top)}`);
    // Links inside a sentence follow the text around them. A small control may reach further than it looks, so the reach is measured.
    if (
      !touch ||
      !top ||
      getComputedStyle(element).display === 'inline' ||
      ['checkbox', 'radio', 'file', 'range'].includes(element.type)
    )
      continue;
    const reach = (stepX, stepY) => {
      let length = 0;
      for (
        let step = 1;
        step < 44 &&
        element.contains(document.elementFromPoint(x + stepX * step, y + stepY * step));
        step++
      )
        length = step;
      return length;
    };
    const tall = box.height >= 44 ? 44 : reach(0, -1) + reach(0, 1),
      broad = box.width >= 44 ? 44 : reach(-1, 0) + reach(1, 0);
    if (Math.min(tall, broad) < 42)
      problems.push(
        `터치 영역이 ${Math.max(Math.round(box.width), broad)}×${Math.max(Math.round(box.height), tall)}px: ${name(element)}`,
      );
  }
  // The arrow of a row floats above everything, so it is looked at where it meets the menu fixed to the bottom.
  const menu = within ? null : document.querySelector('.reader-mobile-nav');
  if (menu && visible(menu))
    for (const arrow of document.querySelectorAll('[popover] button')) {
      if (!visible(arrow)) continue;
      const bar = menu.getBoundingClientRect(),
        middle = (box) => box.top + box.height / 2;
      scrollBy({ top: middle(arrow.getBoundingClientRect()) - middle(bar), behavior: 'instant' });
      for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
      const box = arrow.getBoundingClientRect();
      if (arrow.contains(document.elementFromPoint(box.left + box.width / 2, middle(bar)))) {
        problems.push(`아래 메뉴 위에 떠 있음: ${name(arrow)}`);
        break;
      }
    }
  scrollTo({ top: 0, behavior: 'instant' });
  return [...new Set(problems)];
}
