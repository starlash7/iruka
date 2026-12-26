import { t } from '../../shared/language';
import { Carousel } from '@astryxdesign/core/Carousel';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { IrukaTheme } from '../../ui/IrukaTheme';
import type { PublicWorkDto } from '../../shared/contracts';
import type { HomeShelf } from './buildHomeShelves';
import { useReader } from './ReaderProvider';
import { FeatureCard, LeadCard, ShelfCard } from './ShelfCard';
import './home-shelves.css';

export function HomeShelves({ shelves }: { shelves: readonly HomeShelf[] }) {
  const { href } = useReader();
  return (
    <IrukaTheme>
      <div className="home-shelves" id="home-works">
        {shelves.map((shelf, index) => (
          <section
            key={shelf.id}
            className={`home-shelf home-shelf--${shelf.layout ?? 'poster'}`}
            aria-labelledby={`home-shelf-${index}`}
          >
            <div className="home-shelf-heading">
              <Heading level={2} id={`home-shelf-${index}`}>
                {shelf.title}
              </Heading>
              {shelf.moreHref && <Link href={href(shelf.moreHref)}>{t('전체 보기')}</Link>}
            </div>
            {shelf.layout === 'spotlight' ? (
              <div className="home-spotlight">
                <LeadCard work={shelf.works[0]} />
                <Posters shelf={shelf} works={shelf.works.slice(1)} />
              </div>
            ) : (
              <Posters shelf={shelf} works={shelf.works} />
            )}
          </section>
        ))}
      </div>
    </IrukaTheme>
  );
}
function Posters({ shelf, works }: { shelf: HomeShelf; works: readonly PublicWorkDto[] }) {
  return works.length ? (
    <Carousel aria-label={shelf.title} gap={3} hasSnap hasEdgeFade={false}>
      {works.map((work, index) =>
        shelf.layout === 'wide' ? (
          <FeatureCard key={work.id} work={work} />
        ) : (
          <ShelfCard
            key={work.id}
            work={work}
            rank={shelf.layout === 'rank' ? index + 1 : undefined}
          />
        ),
      )}
    </Carousel>
  ) : null;
}
