import { Component, type ReactNode } from 'react';
import { t } from '../shared/language';
import { Button } from './Button';
import { StateArtwork } from './StateArtwork';

/** React takes the whole page away when drawing it fails. This stands there instead, with the way back. */
export class ScreenGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="screen-guard" role="alert">
        <StateArtwork kind="error" />
        <p>{t('화면을 보여 주다가 문제가 생겼어요. 새로고침해 주세요.')}</p>
        <Button onClick={() => window.location.reload()}>{t('새로고침')}</Button>
      </main>
    );
  }
}
