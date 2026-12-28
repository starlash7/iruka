import { t, tagLabel } from '../../shared/language';
import { BookOpen } from '../../ui/icons';
import type { PublicWorkDto } from '../../shared/contracts';
import { useReader } from './ReaderProvider';
import { useState } from 'react';
import { storyArt } from '../media/storyArt';
import { isEnglish, isOwnLanguage } from './editions';
export function WorkGridLoading() {
  return (
    <div role="status" aria-live="polite" aria-label={t('작품을 불러오는 중')}>
      <div className="reader-work-grid discovery-grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <div className="reader-work-skeleton" key={index}>
            <div />
            <span />
            <span />
          </div>
        ))}
      </div>
    </div>
  );
}
export function WorkCover({
  url,
  title,
  width = 220,
}: {
  url: string | null;
  title: string;
  /** Widest it is shown, in CSS pixels. */ width?: number;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const safe = !!url && /^(https?:\/\/|\/[^/])/.test(url);
  return safe && failedUrl !== url ? (
    <img
      {...storyArt(url, width)}
      alt=""
      loading="lazy"
      decoding="async"
      className={`work-cover-img ${loaded ? 'is-loaded' : ''}`}
      onLoad={() => setLoaded(true)}
      onError={() => setFailedUrl(url)}
    />
  ) : (
    <div
      className="reader-cover-fallback"
      role="img"
      aria-label={t('{title} 표지 없음', { title })}
    >
      <BookOpen size={30} />
      <span className="home-cover-title" aria-hidden="true">
        {title}
      </span>
      <small className="home-cover-note" aria-hidden="true">
        {t('표지 준비 중')}
      </small>
    </div>
  );
}
export function WorkGrid({ works, ranked = false }: { works: PublicWorkDto[]; ranked?: boolean }) {
  const { href } = useReader();
  return (
    <div
      className={`reader-work-grid discovery-grid ${works.length <= 2 ? 'reader-work-grid--small' : ''}`}
    >
      {works.map((work, index) => (
        <article className="reader-work" key={work.id}>
          <a
            className="reader-cover"
            href={href(`/works/${encodeURIComponent(work.id)}`)}
            aria-label={work.title}
          >
            <WorkCover key={work.coverUrl} url={work.coverUrl} title={work.title} />
            {ranked && <span className={`reader-rank reader-rank--${index + 1}`}>{index + 1}</span>}
          </a>
          <div className="reader-work-copy">
            <h3>
              <a href={href(`/works/${encodeURIComponent(work.id)}`)}>{work.title}</a>
            </h3>
            {!isOwnLanguage(work) && (
              <span className="work-language">{isEnglish(work) ? t('영어') : t('한국어')}</span>
            )}
            {work.creatorName && <span className="reader-work-creator">{work.creatorName}</span>}
            <p>{work.description}</p>
            <div className="reader-card-tags">
              {work.tags.slice(0, 2).map((tag) => (
                <a key={tag} href={href(`/tags/${encodeURIComponent(tag)}`)}>
                  #{tagLabel(tag)}
                </a>
              ))}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
