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
