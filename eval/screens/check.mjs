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
    probe = document.body.appendChild(document.createElement('i')),
    paint = (role) => {
      probe.style.color = root.getPropertyValue(`--${role}`);
      return getComputedStyle(probe).color;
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
  probe.remove();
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
  // The language is changed at the top of every page, left of the bell, and only there.
  const top = document.querySelector('.reader-top');
  if (top && visible(top)) {
    const change = top.querySelector('button[lang]'),
      bell = top.querySelector('.reader-notice-bell');
    if (!change || !visible(change)) problems.push('맨 위에 언어 버튼이 없음');
    else if (bell && change.getBoundingClientRect().right > bell.getBoundingClientRect().left + 1)
      problems.push('언어 버튼이 알림 왼쪽에 있지 않음');
    const last = [...top.querySelectorAll('.reader-top-actions *')].filter(visible),
      gap = width - Math.max(...last.map((item) => item.getBoundingClientRect().right));
    if (gap < 12) problems.push(`맨 위 줄이 화면 끝에 붙음(${Math.round(gap)}px)`);
    if (document.querySelector('.site-footer button[lang]'))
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
    for (const words of document.querySelectorAll('.chat-message--assistant .chat-prose')) {
      const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(getComputedStyle(words).backgroundColor)?.[1];
      if (!(Number(alpha) >= 0.6)) {
        problems.push('그림 위의 글에 바탕이 없음');
        break;
      }
    }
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
      const chosen = tab.matches('[aria-selected="true"]'),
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
