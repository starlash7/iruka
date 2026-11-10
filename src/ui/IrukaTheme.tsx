import type { ReactNode } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import '@astryxdesign/core/astryx.css';
import { defaultThemeSlug, themes } from '../astryx-themes';

/** Astryx로 전환한 화면의 경계. 이 안에서만 Astryx 토큰과 컴포넌트 스타일이 적용된다. */
export function IrukaTheme({ children }: { children: ReactNode }) {
  return <Theme theme={themes[defaultThemeSlug]} mode="light">{children}</Theme>;
}
