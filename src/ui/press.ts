/** Everything that can be pressed answers under the finger: it sinks by the same 2px whatever its size, and its ground darkens.
 * The distance and the 150ms are those of the SEED guide (design.md). A press that turns into a scroll is let go by the browser. */
export function answerPresses() {
  // Our answer replaces the grey box a phone draws over a pressed link.
  document.documentElement.style.setProperty('-webkit-tap-highlight-color', 'transparent');
  document.addEventListener('pointerdown', (event) => {
    const item =
      event.button === 0 && event.target instanceof Element
        ? event.target.closest<HTMLElement>('button, a[href], summary, [role="option"]')
        : null;
    if (!item || item.matches(':disabled, [aria-disabled="true"]')) return;
    const style = getComputedStyle(item),
      still = matchMedia('(prefers-reduced-motion: reduce)').matches,
      basis = Math.max(item.offsetHeight, item.offsetWidth / 4, 24),
      clear = style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.backgroundImage === 'none',
      sunk: Keyframe = clear
        ? { backgroundColor: 'color-mix(in srgb, currentColor 8%, transparent)' }
        : { filter: 'brightness(0.94)' };
    // A word inside a sentence would only look like smaller type.
    if (!still && style.display !== 'inline') sunk.scale = String((basis - 2) / basis);
    const press = item.animate([{}, sunk], {
        duration: 150,
        easing: 'cubic-bezier(0, 0, 0.15, 1)',
        fill: 'forwards',
      }),
      release = (event: Event) => {
        // The press takes the focus from what had it, and that blur passes here too; only the window's own ends a press.
        if (event.type === 'blur' && event.target !== window) return;
        for (const end of ends) window.removeEventListener(end, release, true);
        press.reverse();
        press.onfinish = () => press.cancel();
      },
      ends = ['pointerup', 'pointercancel', 'dragstart', 'blur'];
    for (const end of ends) window.addEventListener(end, release, true);
  });
}
