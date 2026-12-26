import { t } from '../../shared/language';
import { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from '../../ui/icons';
import { officialTag, type PublicWorkDto } from '../../shared/contracts';
import { useReader } from './ReaderProvider';
import { pickBannerWorks, safeUrl } from './buildHomeShelves';
import { isNewWork } from './ShelfCard';
import { MotionArt } from '../media/MotionArt';
import { storyArt } from '../media/storyArt';

const brandArt = '/illustrations/story-portal-v1.jpg';
const artOf = (work: PublicWorkDto) => (safeUrl(work.bannerUrl) ? work.bannerUrl! : work.coverUrl!);

/** Key-art carousel: one work at a time, the next covers wait in its corner. */
export function HomeMasthead({
  works,
  loading = false,
}: {
  works: PublicWorkDto[];
  loading?: boolean;
}) {
  const { href } = useReader();
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);
  const featured = pickBannerWorks(works, failed);
  const count = featured.length;
  const current = index < count ? index : 0;
  useEffect(() => {
    if (count < 2 || paused || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % count), 6000);
    return () => window.clearInterval(timer);
  }, [count, paused]);
  if (loading)
    return (
      <section
        className="home-masthead home-masthead--loading"
        aria-busy="true"
        aria-label={t('추천 작품 불러오는 중')}
      >
        <h1 className="home-masthead-hidden">{t('결말까지 가는 이야기')}</h1>
        <div className="home-masthead-stage" />
      </section>
    );
  if (!count)
    return (
      <section className="home-masthead home-masthead--brand" aria-label={t('Iruka 소개')}>
        <img className="home-masthead-art" src={brandArt} alt="" />
        <div className="home-masthead-copy">
          <span className="home-masthead-label">YOUR NEXT STORY</span>
          <h1>
            {t('결말까지 가는')}
            <br />
            {t('이야기')}
          </h1>
          <p>{t('당신의 선택이 결말을 바꿔요.')}</p>
          <a
            className="ui-button ui-button--primary ui-button--sm home-masthead-link"
            href="#home-works"
          >
            {t('이야기 둘러보기')}
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>
      </section>
    );
  const peeks = Array.from(
    { length: Math.min(4, count - 1) },
    (_, i) => featured[(current + 1 + i) % count],
  );
  const move = (step: number) => setIndex((current + step + count) % count);
  return (
    <section
      className="home-masthead"
      aria-label={t('추천 작품')}
      aria-roledescription={t('캐러셀')}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="home-masthead-stage">
        <div
          className="home-masthead-track"
          style={{ transform: `translateX(-${current * 100}%)` }}
        >
          {featured.map((item, i) => {
            const src = artOf(item);
            const badge = item.tags.includes(officialTag) ? 'Iruka ONLY' : null;
            return (
              <a
                key={item.id}
                className="home-masthead-slide"
                href={href(`/works/${encodeURIComponent(item.id)}`)}
                aria-hidden={i !== current}
                tabIndex={i === current ? 0 : -1}
              >
                <img
                  className={`home-masthead-art ${src === item.coverUrl ? 'home-masthead-art--cover' : ''}`}
                  {...storyArt(src)}
                  alt=""
                  decoding="async"
                  fetchPriority={i === 0 ? 'high' : 'auto'}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  onError={() => {
                    setFailed((items) => [...items, item.id]);
                    setIndex(0);
                  }}
                />
                {i === current && <MotionArt image={src} className="home-masthead-art" />}
                <span className="home-masthead-shade" />
                <span className="home-masthead-copy">
                  {(badge || isNewWork(item)) && (
                    <span className="home-masthead-badges">
                      {badge && <span className="home-masthead-badge">{badge}</span>}
                      {isNewWork(item) && (
                        <span className="work-new-badge work-new-badge--inline">NEW</span>
                      )}
                    </span>
                  )}
                  <strong className="home-masthead-title" title={item.title}>
                    {item.title}
                  </strong>
                  <span className="home-masthead-tagline">{item.tagline ?? item.description}</span>
                  <span className="ui-button ui-button--primary ui-button--sm home-masthead-link">
                    {t('자세히 보기')}
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                </span>
              </a>
            );
          })}
        </div>
        {count > 1 && (
          <span className="home-masthead-count" aria-live="polite">
            {current + 1} / {count}
          </span>
        )}
        {count > 1 && (
          <button
            className="home-masthead-next"
            onClick={() => move(1)}
            aria-label={t('다음 작품')}
          >
            <ChevronRight size={20} />
          </button>
        )}
        {count > 1 && (
          <button
            className="home-masthead-prev"
            onClick={() => move(-1)}
            aria-label={t('이전 작품 보기')}
          >
            <ChevronLeft size={20} />
          </button>
        )}
      </div>
      {peeks.length > 0 && (
        <div className="home-masthead-queue">
          {peeks.map((item, i) => (
            <button
              key={`${item.id}-${i}`}
              className="home-masthead-peek"
              onClick={() => move(i + 1)}
              aria-label={t('{title} 보기', { title: item.title })}
            >
              <img {...storyArt(item.coverUrl!, 72)} alt="" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
