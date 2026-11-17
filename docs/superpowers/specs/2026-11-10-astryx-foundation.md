# Astryx 도입 기반

승인: 사용자 요청 "Meta Astryx UI/UX 채택", 도입 방식 "기반 먼저, 화면별 순차 전환"(2026-11-10).
기준 브랜치: `starlash7/fix-logged-in-pages` f4760dc.

- `@astryxdesign/core` 0.7.11은 React 19 이상을 요구한다. `react`/`react-dom`/타입을 19로 올린다.
  기존 의존성은 React 19를 지원한다. 타입 오류는 인자 없는 `useRef` 두 곳뿐이다.
- 테마는 `src/themes/iruka/irukaTheme.ts` 하나다. neutral 테마를 확장하고 design.md의 흰색·핑크
  색상, 22px/18px/pill 형태, Pretendard, 기본 control 높이 44px을 토큰으로 옮긴다. light 전용이다.
- 빌드 산출물(`iruka.js`, `iruka.css`, `*.d.ts`)과 `src/astryx-themes.ts`는 CLI가 생성하며 직접 수정하지 않는다.
  테마 수정 후 `npx astryx theme build src/themes/iruka/irukaTheme.ts`를 다시 실행한다.
- 전환 경계는 `src/ui/IrukaTheme.tsx`다. 전환한 화면만 이 경계로 감싼다. 테마 CSS는
  `[data-astryx-theme]` 범위에만 적용되고 `astryx.css`는 class 기반이라 미전환 화면은 변하지 않는다.
- `src/styles.css`의 전역 element 규칙(a, button, h1–h3, p, dl/dt/dd, role=alert)은
  `:where(:not([data-astryx-theme] *))`로 경계 안에서만 제외한다. 특이도와 순서는 그대로다.
- Astryx `reset.css`는 미전환 화면의 기본값을 바꾸므로 전체 전환 전까지 `vite.config.ts`에서 `@scope ([data-astryx-theme])`로 감싸 전환 화면에만 적용한다.
- `IrukaTheme`은 한국어 Astryx 문구를 제공하고, 이미 경계 안이면 다시 감싸지 않는다.
- 첫 전환은 404 화면이다. 문구는 유지하고 Astryx `EmptyState`와 `Button`을 사용한다.
- 기존 `src/ui` 컴포넌트와 화면별 CSS는 해당 화면을 전환할 때 함께 교체한다. 한 번에 바꾸지 않는다.
- 새 화면 카피, API, DB, 환경변수는 추가하지 않는다. 경쟁 서비스 자산은 사용하지 않는다.

검증: 테마 토큰과 경계 범위 테스트, 404와 미전환 화면의 390/768/1440 확인, 전체 테스트와 빌드.
