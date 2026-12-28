import { t, tagLabel } from '../../shared/language';
import type { RoutePageProps } from '../../routes/paths';
import { officialTag } from '../../shared/contracts';
import { Carousel } from '@astryxdesign/core/Carousel';
import { IrukaTheme } from '../../ui/IrukaTheme';
import { ReaderSession } from './ReaderSession';
import { ReaderLayout } from './ReaderLayout';
import { useReader } from './ReaderProvider';
import { useResource } from './useResource';
import { ResourceState } from './ResourceState';
import { WorkGridLoading } from './WorkGrid';
import { ChatList } from '../chat/ChatList';
import { HomeSearch } from './HomeSearch';
import { HomeMasthead } from './HomeMasthead';
import { HomeIntro } from './HomeIntro';
import { HomeShelves } from './HomeShelves';
import { buildHomeShelves, getUsefulTags } from './buildHomeShelves';
import { GenreFace } from '../../ui/GenreFace';
import './home-discovery.css';
/** The login service answers a moment late. Its own stored key tells which title to start with, so the page does not jump. */
const mayBeSignedIn = () => {
  try {
    return !!localStorage.getItem('privy:token');
  } catch {
    return false;
  }
};
export default function HomePage(_props: RoutePageProps) {
  const { api, href } = useReader();
  const works = useResource(() => api.listWorks(), [api], 'works');
  // Secondary shelves: a failed request only hides its own shelf.
  const only = useResource(() => api.listWorks({ tag: officialTag }), [api], 'works-only');
  const ranking = useResource(() => api.getRanking(), [api], 'ranking');
  const tags = getUsefulTags(works.data ?? [])
    .slice(0, 12)
    .map(({ tag }) => tag);
  const shelves = buildHomeShelves({
    works: works.data ?? [],
    only: only.data ?? [],
    ranking: ranking.data ?? [],
  });
  return (
    <ReaderLayout headerSearch={<HomeSearch />}>
      <div className="reader-content discovery-page home-discovery">
        <ReaderSession>
          {({ ready, identity }) =>
            identity || (!ready && mayBeSignedIn()) ? (
              <h1 className="home-sr-only">{t('Iruka 작품 탐색')}</h1>
            ) : (
              <HomeIntro />
            )
          }
        </ReaderSession>
        <IrukaTheme>
          <nav className="reader-chips home-tags" aria-label={t('작품 탐색')}>
            <Carousel aria-label={t('작품 탐색')} gap={2}>
              <a href={href('/')} aria-current="page">
                {t('발견')}
              </a>
              <a href={href('/search')}>{t('전체 작품')}</a>
              {tags.map((tag) => (
                <a key={tag} href={href(`/tags/${encodeURIComponent(tag)}`)}>
                  <GenreFace tag={tag} size={26} />
                  {tagLabel(tag)}
                </a>
              ))}
            </Carousel>
          </nav>
        </IrukaTheme>
        <HomeMasthead works={works.data ?? []} loading={works.loading && !works.data} />
        <div className="home-continue">
          <ChatList hideWhenSignedOut />
        </div>
        {works.loading ? (
          <WorkGridLoading />
        ) : works.error ? (
          <ResourceState error={works.error} retry={works.reload} />
        ) : shelves.length ? (
          <HomeShelves shelves={shelves} />
        ) : (
          <ResourceState empty={t('공개된 작품이 아직 없어요.')} />
        )}
      </div>
    </ReaderLayout>
  );
}
