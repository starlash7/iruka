import { t } from '../../shared/language';
import { useEffect, useState } from 'react';
import { Check, Download, Link2, Share2 } from 'lucide-react';
import { Button } from '../../ui';
import { createEndingImage, shareEnding, type EndingCardInfo } from './endingImage';

type Made = { file: File; url: string };
/** Makes the picture when the sheet opens, so it is ready before a share button is pressed: Safari refuses to share anything made after the tap. */
export function EndingShare({
  title,
  workTitle,
  collection,
  artUrl,
  url,
}: Omit<EndingCardInfo, 'address'> & { artUrl: string | null; url: string }) {
  const [image, setImage] = useState<Made | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true,
      made: string | null = null;
    void createEndingImage({ title, workTitle, collection, address: window.location.host }, artUrl)
      .catch(() => null)
      .then((file) => {
        if (!active) return;
        if (!file) {
          setFailed(true);
          return;
        }
        made = URL.createObjectURL(file);
        setImage({ file, url: made });
      });
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [title, workTitle, collection, artUrl]);
  const send = (device: Parameters<typeof shareEnding>[1]) =>
    shareEnding({ title, workTitle, collection, url, image: image?.file ?? null }, device);
  return (
    <EndingShareOptions
      title={title}
      image={image}
      failed={failed}
      canShare={typeof navigator.share === 'function'}
      onShare={() => void send(navigator)}
      onCopy={async () => (await send({ clipboard: navigator.clipboard })) === 'copied'}
    />
  );
}
export function EndingShareOptions({
  title,
  image,
  failed,
  canShare,
  onShare,
  onCopy,
}: {
  title: string;
  image: Made | null;
  failed: boolean;
  canShare: boolean;
  onShare: () => void;
  onCopy: () => Promise<boolean>;
}) {
  const [copy, setCopy] = useState<'copied' | 'failed' | null>(null);
  useEffect(() => {
    if (!copy) return;
    const timer = setTimeout(() => setCopy(null), 2000);
    return () => clearTimeout(timer);
  }, [copy]);
  return (
    <div className="ending-share">
      <div className="ending-share-preview">
        {image ? (
          <img
            src={image.url}
            alt={t("'{title}' 엔딩 공유 이미지", { title })}
            width="1080"
            height="1350"
          />
        ) : (
          <p role="status">
            {failed
              ? t('이미지를 만들지 못했어요. 링크는 공유할 수 있어요.')
              : t('이미지를 만드는 중')}
          </p>
        )}
      </div>
      <div className="ending-buttons">
        {canShare && (
          <Button size="lg" className="is-wide" disabled={!image && !failed} onClick={onShare}>
            <Share2 size={17} aria-hidden="true" />
            {t('공유하기')}
          </Button>
        )}
        {image && (
          <a
            className={`ui-button ui-button--lg ui-button--${canShare ? 'secondary' : 'primary'}`}
            href={image.url}
            download={image.file.name}
          >
            <Download size={17} aria-hidden="true" />
            {t('이미지 저장')}
          </a>
        )}
        <Button
          size="lg"
          variant="secondary"
          className={image ? undefined : 'is-wide'}
          onClick={() => void onCopy().then((done) => setCopy(done ? 'copied' : 'failed'))}
        >
          {copy === 'copied' ? (
            <Check size={17} aria-hidden="true" />
          ) : (
            <Link2 size={17} aria-hidden="true" />
          )}
          <span aria-live="polite">
            {copy === 'copied'
              ? t('복사됨')
              : copy === 'failed'
                ? t('복사하지 못했어요')
                : t('링크 복사')}
          </span>
        </Button>
      </div>
      {image && (
        <small className="ending-share-hint">
          {t('저장되지 않으면 이미지를 길게 눌러 주세요.')}
        </small>
      )}
    </div>
  );
}
