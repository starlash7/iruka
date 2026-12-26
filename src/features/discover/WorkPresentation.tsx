import { t } from '../../shared/language';
import type { PublicWorkDetailDto } from '../../shared/contracts';
import { StoryImage } from '../media/StoryImage';
import { StoryText, hasInlineStoryImage } from '../media/StoryText';
import { WorkCover } from './WorkGrid';
import { loadPublicImage } from '../media/publicImages';
import { ChevronDown } from '../../ui/icons';
import './work-detail.css';
const introductionImages = (work: PublicWorkDetailDto) =>
  (work.snapshot?.gallery ?? []).filter(
    (item) => item.introduction && item.imageUrl !== work.bannerUrl,
  );
/** A work without a longer description or pictures for it has no introduction to show. */
export const hasIntroduction = (work: PublicWorkDetailDto) =>
  !!work.description.trim() || !!introductionImages(work).length;
type Props = {
  work: PublicWorkDetailDto;
  loadImage?: (url: string, signal?: AbortSignal) => Promise<Blob>;
};
export function WorkPresentation({ work, loadImage }: Props) {
  const snapshot = work.snapshot,
    gallery = snapshot?.gallery ?? [],
    imageLoader = loadImage ?? loadPublicImage;
  return (
    <>
      {hasIntroduction(work) && (
        <section className="reader-detail-section" id="work-introduction">
          <h2>{t('작품 소개')}</h2>
          <p className="reader-prose">{work.description}</p>
          <div className="work-introduction-images">
            {introductionImages(work).map((item) => (
              <StoryImage
                loadImage={imageLoader}
                key={item.id}
                url={item.imageUrl}
                alt={item.title || work.title}
              />
            ))}
          </div>
        </section>
      )}
      {gallery.some((item) => !item.introduction) && (
        <section className="reader-detail-section" id="work-gallery">
          <h2>{t('작품 이미지')}</h2>
          <div className="work-gallery">
            {gallery
              .filter((item) => !item.introduction)
              .map((item) => (
                <div key={item.id}>
                  <StoryImage
                    loadImage={imageLoader}
                    url={item.imageUrl}
                    alt={item.title || work.title}
                  />
                  <p>{item.title}</p>
                </div>
              ))}
          </div>
        </section>
      )}
      {!!snapshot?.openings.length && (
        <section className="reader-detail-section" id="work-openings">
          <h2>{t('시작 상황')}</h2>
          {snapshot.openings.map((opening, index) => (
            <details key={opening.id} open={index === 0 || undefined}>
              <summary>
                {opening.title}
                <ChevronDown className="work-chevron" size={18} aria-hidden="true" />
              </summary>
              {opening.imageUrl &&
                !hasInlineStoryImage(
                  `${opening.prologue}\n${opening.firstMessage}`,
                  opening.imageUrl,
                  snapshot.images,
                ) && (
                  <StoryImage
                    loadImage={imageLoader}
                    url={opening.imageUrl}
                    alt={t('{title} 장면', { title: opening.title })}
                  />
                )}
              <StoryText loadImage={imageLoader} text={opening.prologue} images={snapshot.images} />
              {opening.firstMessage && (
                <blockquote>
                  <StoryText
                    loadImage={imageLoader}
                    text={opening.firstMessage}
                    images={snapshot.images}
                  />
                </blockquote>
              )}
            </details>
          ))}
        </section>
      )}
    </>
  );
}
export function WorkCast({ work, loadImage = loadPublicImage }: Props) {
  const characters = work.snapshot?.characters ?? [];
  return characters.length ? (
    <section className="reader-detail-section" id="work-characters">
      <h2>{t('등장인물')}</h2>
      <div className="work-cast">
        {characters.map((character) => (
          <article key={character.id}>
            <div className="work-cast-portrait">
              {character.imageUrl ? (
                <StoryImage loadImage={loadImage} url={character.imageUrl} alt={character.name} />
              ) : (
                <WorkCover url={null} title={character.name} />
              )}
            </div>
            <strong>{character.name}</strong>
            {character.caption && <p>{character.caption}</p>}
          </article>
        ))}
      </div>
    </section>
  ) : null;
}
export function WorkGuide({ work }: Props) {
  const guide = work.snapshot?.playGuide;
  return guide ? (
    <details className="reader-detail-section work-guide" id="work-guide" open>
      <summary>
        {t('플레이 가이드')}
        <ChevronDown className="work-chevron" size={18} aria-hidden="true" />
      </summary>
      <p className="reader-prose">{guide}</p>
    </details>
  ) : null;
}
