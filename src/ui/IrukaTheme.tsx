import { language } from '../shared/language';
import { createContext, useContext, type ReactNode } from 'react';
import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import koKR from '@astryxdesign/core/locales/ko-KR.generated.js';
import { Theme } from '@astryxdesign/core/theme';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import { defaultThemeSlug, themes } from '../astryx-themes';

// English is built into Astryx.
const messages = { 'ko-KR': koKR };
const InsideTheme = createContext(false);

/** Astryx로 전환한 화면의 경계. 이 안에서만 Astryx 토큰과 컴포넌트 스타일이 적용된다.
 * 이미 경계 안이면 다시 감싸지 않는다. */
export function IrukaTheme({ children }: { children: ReactNode }) {
  if (useContext(InsideTheme)) return <>{children}</>;
  return (
    <InsideTheme.Provider value={true}>
      <InternationalizationProvider
        locale={language() === 'en' ? 'en' : 'ko-KR'}
        messages={messages}
      >
        <Theme theme={themes[defaultThemeSlug]} mode="light">
          {children}
        </Theme>
      </InternationalizationProvider>
    </InsideTheme.Provider>
  );
}
