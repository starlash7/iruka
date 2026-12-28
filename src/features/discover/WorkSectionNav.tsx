import { t } from '../../shared/language';
import { useEffect, useRef, useState } from 'react';

/** The parts of a story page. The part being read is marked and kept in view; a thin bar shows how much of the row is out of sight. */
export function WorkSectionNav({
  sections,
}: {
  sections: readonly { id: string; label: string }[];
}) {
  const row = useRef<HTMLElement>(null),
    bar = useRef<HTMLSpanElement>(null),
    // A pressed part near the end of the page may never reach the top, so it stays marked until the reader scrolls again.
    pressed = useRef<string | null>(null);
  const [current, setCurrent] = useState(sections[0]?.id);
  const ids = sections.map((section) => section.id).join();
  useEffect(() => {
    const parts = ids.split(',');
    let frame = 0;
    function read() {
      frame = 0;
      if (pressed.current) return;
      const line = (row.current?.getBoundingClientRect().bottom ?? 0) + 40,
        end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      let found = parts[0],
        nearest = -Infinity;
      for (const id of parts) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        // Two parts side by side start at the same height; the first one named is the story.
        if (top !== undefined && (top <= line || end) && top > nearest + 1) {
          found = id;
          nearest = top;
        }
      }
      setCurrent(found);
    }
    const later = () => (frame ||= requestAnimationFrame(read)),
      release = () => (pressed.current = null),
      hands = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    read();
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    for (const hand of hands) window.addEventListener(hand, release, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', later);
      window.removeEventListener('resize', later);
      for (const hand of hands) window.removeEventListener(hand, release);
    };
  }, [ids]);
  useEffect(() => {
    const nav = row.current,
      tab = nav?.querySelector<HTMLElement>('[aria-current]');
    if (!nav || !tab) return;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    nav.scrollTo?.({
      left: tab.offsetLeft - nav.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2,
      behavior: calm ? 'instant' : 'smooth',
    });
  }, [current]);
  useEffect(() => {
    const nav = row.current;
    if (!nav) return;
    function measure() {
      const track = bar.current,
        thumb = track?.firstElementChild as HTMLElement | null;
      if (!nav || !track || !thumb) return;
      track.hidden = nav.scrollWidth <= nav.clientWidth + 1;
      thumb.style.width = `${(nav.clientWidth / nav.scrollWidth) * 100}%`;
      thumb.style.left = `${(nav.scrollLeft / nav.scrollWidth) * 100}%`;
    }
    measure();
    nav.addEventListener('scroll', measure, { passive: true });
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    sizes?.observe(nav);
    void document.fonts?.ready.then(measure);
    return () => {
      nav.removeEventListener('scroll', measure);
      sizes?.disconnect();
    };
  }, [ids]);
  return (
    <div className="work-sections">
      <nav ref={row} className="work-section-nav" aria-label={t('작품 정보')}>
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            aria-current={section.id === current ? 'location' : undefined}
            onClick={() => {
              pressed.current = section.id;
              setCurrent(section.id);
            }}
          >
            {section.label}
          </a>
        ))}
      </nav>
      <span ref={bar} className="work-section-bar" aria-hidden="true" hidden>
        <span />
      </span>
    </div>
  );
}
