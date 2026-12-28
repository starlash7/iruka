import { Component, type ReactNode } from 'react';
import { forgetCache } from '../features/discover/useResource';
import { t } from '../shared/language';
import { Button } from './Button';
import { StateArtwork } from './StateArtwork';

/** React takes the whole page away when drawing it fails. This draws it once more, without what an older version of
 * the site left in the browser, and if that fails too it stands there instead, with the way back. */
export class ScreenGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  retriedAt = -Infinity;
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    forgetCache();
    if (performance.now() - this.retriedAt < 10_000) return;
    this.retriedAt = performance.now();
    this.setState({ failed: false });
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
