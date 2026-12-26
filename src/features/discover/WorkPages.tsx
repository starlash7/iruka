import { t } from '../../shared/language';
import type { PublicWorkDto } from '../../shared/contracts';
import { Button } from '../../ui';
import type { StateArt } from '../../ui/StateArtwork';
import { ResourceState } from './ResourceState';
import { WorkGrid, WorkGridLoading } from './WorkGrid';
import type { usePages } from './usePages';

export function WorkPages({
  state,
  empty,
  artwork = 'stories',
  emptyAction,
}: {
  state: ReturnType<typeof usePages<PublicWorkDto>>;
  empty: string;
  artwork?: StateArt;
  emptyAction?: { href: string; label: string };
}) {
  return (
    <>
      {state.loading ? (
        <WorkGridLoading />
      ) : state.error ? (
        <ResourceState {...state} retry={state.reload} />
      ) : state.data?.length ? (
        <WorkGrid works={state.data} />
      ) : (
        <ResourceState empty={empty} artwork={artwork} action={emptyAction} />
      )}
      {state.moreError && <p role="alert">{state.moreError.message}</p>}
      {state.hasMore && (
        <div className="reader-load-more">
          <Button
            variant="secondary"
            disabled={state.loadingMore}
            onClick={() => void state.loadMore()}
          >
            {state.loadingMore
              ? t('불러오는 중…')
              : state.moreError
                ? t('추가 불러오기 다시 시도')
                : t('작품 더 보기')}
          </Button>
        </div>
      )}
    </>
  );
}
