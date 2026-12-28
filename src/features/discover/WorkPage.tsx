import { t } from '../../shared/language';
import { BookOpen, ChatText, Episodes, Finish, Globe, Users } from '../../ui/icons';
import { WorkShare } from './WorkShare';
import { officialTag } from '../../shared/contracts';
import { ApiClientError } from '../../shared/apiClient';
import { useEffect, useRef, useState } from 'react';
import type { RoutePageProps } from '../../routes/paths';
import { ReaderLayout } from './ReaderLayout';
import { useReader } from './ReaderProvider';
import { useResource } from './useResource';
import { ResourceState } from './ResourceState';
import { MotionArt } from '../media/MotionArt';
import { storyArt, storyName } from '../media/storyArt';
import { isEnglish, isOwnLanguage, ownEdition } from './editions';
import { WorkSectionNav } from './WorkSectionNav';
import { WorkCover } from './WorkGrid';
import { StartChatSheet } from '../chat/StartChatSheet';
import { WorkConversationActions } from './WorkConversationActions';
import { WorkFavorite } from './WorkFavorite';
import { WorkComments } from './WorkComments';
import { WorkEndings } from './WorkEndings';
import { WorkStoryMap } from './WorkStoryMap';
import { WorkCast, WorkGuide, WorkPresentation, hasIntroduction } from './WorkPresentation';
import { WorkTags } from './WorkTags';
import './work-detail.css';

export default function WorkPage({ params, authEnabled = false }: RoutePageProps) {
  const { api, href } = useReader();
  const state = useResource(async () => {
    const work = await api.getWork(params.id).catch((error) => {
      // A malformed id is just a missing work to the reader.
      throw error instanceof ApiClientError && error.status === 400
        ? new ApiClientError('NOT_FOUND', t('작품을 찾을 수 없어요.'), 404, error.requestId)
        : error;
    });
    // A link to the other edition, or a change of language on this page, opens the story in the reader's language.
    if (isOwnLanguage(work) || !storyName(work.coverUrl)) return work;
    const own = ownEdition(work, await api.listWorks().catch(() => []));
    return own === work ? work : api.getWork(own.id).catch(() => work);
  }, [api, params.id]);
  const [starting, setStarting] = useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('start') === '1',
  );
  useEffect(() => {
    if (!starting) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('start')) {
      url.searchParams.delete('start');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, [starting]);
  const startButton = useRef<HTMLButtonElement | null>(null);
  function closeStart() {
    setStarting(false);
    requestAnimationFrame(() => startButton.current?.focus());
  }
  const work = state.data;
  useEffect(() => {
    if (!work || work.id === params.id) return;
    const { search, hash } = window.location;
    window.history.replaceState(
      window.history.state,
      '',
      href(`/works/${encodeURIComponent(work.id)}`) + search + hash,
    );
  }, [work, params.id, href]);
  useEffect(() => {
    if (!work) return;
    document.title = `${work.title} | Iruka`;
    return () => {
      document.title = 'Iruka';
    };
  }, [work]);
  // The order in which a phone shows them, so the mark moves along the row while reading down.
  const sections = [
    { id: 'work-introduction', label: t('작품 소개'), visible: !!work && hasIntroduction(work) },
    { id: 'work-characters', label: t('등장인물'), visible: !!work?.snapshot?.characters.length },
    {
      id: 'work-gallery',
      label: t('작품 이미지'),
      visible: !!work?.snapshot?.gallery?.some((item) => !item.introduction),
    },
    { id: 'work-openings', label: t('시작 상황'), visible: !!work?.snapshot?.openings.length },
    { id: 'work-guide', label: t('플레이 가이드'), visible: !!work?.snapshot?.playGuide },
    { id: 'work-episodes', label: t('회차'), visible: !!work?.snapshot?.episodes?.length },
    {
      id: 'work-endings',
      label: t('엔딩 모음'),
      visible: !!work?.publishedVersionId && (work?.endingCount ?? 0) > 0,
    },
    { id: 'work-comments', label: t('댓글'), visible: !!work?.publishedVersionId },
  ].filter((section) => section.visible);

  return (
    <ReaderLayout active="work">
      <div className="reader-content discovery-page work-page">
        {state.loading || state.error ? (
          <>
            <a className="reader-back" href={href('/')}>
              {t('← 작품 탐색')}
            </a>
            <h1>{t('작품 상세')}</h1>
            <ResourceState {...state} retry={state.reload} />
          </>
        ) : (
          work && (
            <>
              <section className="work-hero">
                {(work.bannerUrl || work.coverUrl) && (
                  <div
                    className={`work-hero-backdrop ${work.bannerUrl ? '' : 'work-hero-backdrop--cover'}`}
                    aria-hidden="true"
                  >
                    <img
                      {...storyArt(work.bannerUrl ?? work.coverUrl!)}
                      alt=""
                      fetchPriority="high"
                    />
                    <MotionArt image={work.bannerUrl ?? work.coverUrl!} />
                  </div>
                )}
                <a className="reader-back" href={href('/')}>
                  {t('← 작품 탐색')}
                </a>
                <div className="work-hero-cover">
                  <WorkCover
                    key={work.coverUrl}
                    url={work.coverUrl}
                    title={work.title}
                    width={240}
                  />
                </div>
                <div className="work-overview">
                  <h1>{work.title}</h1>
                  {work.snapshot?.tagline && (
                    <p className="reader-tagline">“{work.snapshot.tagline}”</p>
                  )}
                  <p className="work-creator">
                    {work.tags.includes(officialTag) && (
                      <span className="work-only">Iruka ONLY</span>
                    )}
                    {work.creatorName ??
                      (work.tags.includes(officialTag) ? t('Iruka 오리지널') : '')}
                  </p>
                  <ul className="work-facts">
                    {!isOwnLanguage(work) && (
                      <li className="work-language">
                        <Globe size={13} aria-hidden="true" />
                        {isEnglish(work) ? t('영어') : t('한국어')}
                      </li>
                    )}
                    <li>
                      <BookOpen size={13} aria-hidden="true" />
                      {work.mode === 'story' ? t('스토리') : t('캐릭터')}
                    </li>
                    {work.endingCount > 0 && (
                      <li className="work-endings">
                        <Finish size={13} aria-hidden="true" />
                        {t('엔딩 {endingCount}개', { endingCount: work.endingCount })}
                      </li>
                    )}
                    {!!work.snapshot?.characters.length && (
                      <li>
                        <Users size={13} aria-hidden="true" />
                        {t('등장인물 {length}명', { length: work.snapshot.characters.length })}
                      </li>
                    )}
                    {!!work.snapshot?.episodes?.length && (
                      <li>
                        <Episodes size={13} aria-hidden="true" />
                        {t('{length}화 구성', { length: work.snapshot.episodes.length })}
                      </li>
                    )}
                    {(work.snapshot?.openings.length ?? 0) > 1 && (
                      <li>
                        <ChatText size={13} aria-hidden="true" />
                        {t('시작 상황 {length}개', { length: work.snapshot!.openings.length })}
                      </li>
                    )}
                  </ul>
                  <WorkTags tags={work.tags.filter((tag) => tag !== officialTag)} />
                  <div className="work-start-action">
                    <WorkConversationActions
                      workId={work.id}
                      published={!!work.publishedVersionId}
                      authEnabled={authEnabled}
                      onStart={(button) => {
                        startButton.current = button;
                        setStarting(true);
                      }}
                    />
                    {!work.publishedVersionId && (
                      <p id="work-start-unavailable" className="reader-start-note">
                        {t('아직 발행되지 않은 작품이에요.')}
                      </p>
                    )}
                  </div>
                  <div className="work-secondary-actions">
                    <WorkFavorite workId={work.id} authEnabled={authEnabled} />
                    <WorkShare title={work.title} />
                  </div>
                </div>
              </section>

              <WorkSectionNav sections={sections} />
              <div className="work-columns">
                <div className="work-main">
                  <WorkPresentation work={work} />
                  <WorkStoryMap
                    workId={work.id}
                    episodes={work.snapshot?.episodes ?? []}
                    authEnabled={authEnabled}
                  />
                  {work.publishedVersionId && (
                    <WorkComments workId={work.id} authEnabled={authEnabled} />
                  )}
                </div>
                <div className="work-aside">
                  <WorkCast work={work} />
                  {work.publishedVersionId && (
                    <WorkEndings
                      workId={work.id}
                      count={work.endingCount}
                      coverUrl={work.coverUrl}
                      authEnabled={authEnabled}
                    />
                  )}
                  <WorkGuide work={work} />
                </div>
              </div>
              <StartChatSheet
                open={starting}
                onClose={closeStart}
                work={work}
                authEnabled={authEnabled}
              />
            </>
          )
        )}
      </div>
    </ReaderLayout>
  );
}
