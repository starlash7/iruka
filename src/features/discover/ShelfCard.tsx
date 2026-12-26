import { t, tagLabel } from '../../shared/language';
import { Text } from '@astryxdesign/core/Text';
import { officialTag, type PublicWorkDto } from '../../shared/contracts';
import { useReader } from './ReaderProvider';
import { WorkCover } from './WorkGrid';
import { storyArt } from '../media/storyArt';

/** Works first published within the last two weeks get a NEW badge. */
export const isNewWork = (work: PublicWorkDto, now = Date.now()) =>
  now - Date.parse(work.createdAt) < 14 * 864e5;

/** Poster card: many works fit in one glance. The whole card is one link. */
export function ShelfCard({ work, rank }: { work: PublicWorkDto; rank?: number }) {
  const { href } = useReader();
  const official = work.tags.includes(officialTag);
  return (
    <a className="shelf-card" href={href(`/works/${encodeURIComponent(work.id)}`)}>
      <span className="shelf-card-cover">
        {rank && (
          <span className="shelf-card-rank" aria-label={t('{rank}위', { rank })}>
            {rank}
          </span>
        )}
        <WorkCover key={work.coverUrl} url={work.coverUrl} title={work.title} width={240} />
        {official && (
          <span className="shelf-card-only">
            <span>
              Iruka <b>ONLY</b>
            </span>
          </span>
        )}
        {isNewWork(work) && <span className="work-new-badge">NEW</span>}
      </span>
      <Text
        weight="semibold"
        display="block"
        maxLines={2}
        hasTruncateTooltip={false}
        className="shelf-card-title"
      >
        {work.title}
      </Text>
      <Text type="supporting" display="block" maxLines={1} hasTruncateTooltip={false}>
        {work.creatorName ??
          (official
            ? t('Iruka 오리지널')
            : work.tags
                .slice(0, 2)
                .map((tag) => `#${tagLabel(tag)}`)
                .join(' '))}
      </Text>
    </a>
  );
}

/** Wide key-art card for the curated shelf. */
export function FeatureCard({ work }: { work: PublicWorkDto }) {
  const { href } = useReader();
  const art = work.bannerUrl ?? work.coverUrl;
  return (
    <a className="feature-card" href={href(`/works/${encodeURIComponent(work.id)}`)}>
      {isNewWork(work) && <span className="work-new-badge">NEW</span>}
      <span className="feature-card-art">
        {art ? (
          <img
            {...storyArt(art, 460)}
            alt=""
            loading="lazy"
            className={work.bannerUrl ? '' : 'feature-card-art--cover'}
          />
        ) : (
          <WorkCover url={null} title={work.title} />
        )}
      </span>
      <span className="feature-card-bar">
        <span className="feature-card-copy">
          <span className="feature-card-title">{work.title}</span>
          <span className="feature-card-line">{work.tagline ?? work.description}</span>
        </span>
        <span className="feature-card-start">{t('시작')}</span>
      </span>
    </a>
  );
}

/** One work shown large at the head of a genre shelf. */
export function LeadCard({ work }: { work: PublicWorkDto }) {
  const { href } = useReader();
  const art = work.bannerUrl ?? work.coverUrl;
  return (
    <a className="lead-card" href={href(`/works/${encodeURIComponent(work.id)}`)}>
      {art ? (
        <img
          className={`lead-card-art ${work.bannerUrl ? '' : 'feature-card-art--cover'}`}
          {...storyArt(art, 640)}
          alt=""
          loading="lazy"
          decoding="async"
        />
      ) : (
        <WorkCover url={null} title={work.title} />
      )}
      <span className="lead-card-copy">
        <strong>{work.title}</strong>
        <span>{work.tagline ?? work.description}</span>
      </span>
    </a>
  );
}
