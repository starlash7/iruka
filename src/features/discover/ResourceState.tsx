import { t } from '../../shared/language';
import { StateArtwork } from '../../ui/StateArtwork';
import type { StateArt } from '../../ui/StateArtwork';
import { Button } from '../../ui';
import { ApiClientError } from '../../shared/apiClient';
import { useReader } from './ReaderProvider';
export function ResourceState({
  loading,
  error,
  retry,
  empty,
  loadingText = t('불러오는 중'),
  artwork = 'stories',
  action,
}: {
  loading?: boolean;
  error?: Error | null;
  retry?: () => void;
  empty?: string;
  loadingText?: string;
  artwork?: StateArt | false;
  action?: { href: string; label: string };
}) {
  const { href } = useReader();
  if (loading)
    return (
      <div className="reader-state" role="status" aria-live="polite">
        <img
          className="reader-loading-mark"
          src="/brand/iruka-logomark.svg"
          alt=""
          width="36"
          height="36"
        />
        {loadingText}
      </div>
    );
  if (error)
    return (
      <div className="reader-state reader-error" role="alert">
        <StateArtwork kind="error" />
        <p>
          {error instanceof TypeError ||
          /failed to fetch|networkerror|load failed/i.test(error.message)
            ? t('연결이 잠시 불안정해요. 다시 시도해 주세요.')
            : error.message}
        </p>
        {error instanceof ApiClientError && error.status === 401 && (
          <a href={href('/account')}>{t('로그인')}</a>
        )}
        {error instanceof ApiClientError && error.status === 404 ? (
          <a className="ui-button ui-button--secondary" href={href('/search')}>
            {t('작품 탐색')}
          </a>
        ) : (
          retry && (
            <Button variant="secondary" onClick={retry}>
              {t('다시 시도')}
            </Button>
          )
        )}
      </div>
    );
  return (
    <div className="reader-state reader-state--empty">
      {artwork && <StateArtwork kind={artwork} />}
      <p>{empty ?? t('아직 작품이 없어요.')}</p>
      {action && (
        <a className="ui-button ui-button--secondary" href={action.href}>
          {action.label}
        </a>
      )}
    </div>
  );
}
