import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { IrukaTheme } from './IrukaTheme';

export function NotFoundState({ homeHref }: { homeHref: string }) {
  return <IrukaTheme>
    <EmptyState headingLevel={1} title="페이지를 찾을 수 없어요"
      actions={<Button variant="primary" label="홈으로" href={homeHref} />} />
  </IrukaTheme>;
}
