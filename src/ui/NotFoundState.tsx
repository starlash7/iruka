import { t } from '../shared/language';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { StateArtwork } from './StateArtwork';
import { IrukaTheme } from './IrukaTheme';

export function NotFoundState({ homeHref }: { homeHref: string }) {
  return (
    <IrukaTheme>
      <EmptyState
        headingLevel={1}
        icon={<StateArtwork />}
        title={t('페이지를 찾을 수 없어요')}
        actions={<Button variant="primary" label={t('홈으로')} href={homeHref} />}
      />
    </IrukaTheme>
  );
}
