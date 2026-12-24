# Astryx 화면별 전환 계획

근거: docs/superpowers/specs/2026-11-10-astryx-foundation.md.
전환한 화면은 `IrukaTheme` 경계 안에서 Astryx 컴포넌트만 사용하고, 그 화면의 기존 CSS와
`src/ui` 사용을 같은 변경에서 제거한다. 문구와 API 계약은 바꾸지 않는다.

## 기반

- [x] `package.json`, lockfile: React 19, `@astryxdesign/core`, `@astryxdesign/theme-neutral`, `@stylexjs/stylex`, `@astryxdesign/cli`
- [x] `RestoredWallet.tsx`, `features/wallet/index.tsx`: React 19 `useRef` 초기값
- [x] `src/themes/iruka/**`, `src/astryx-themes.ts`: Iruka 테마와 생성 모듈
- [x] `src/ui/IrukaTheme.tsx`: 전환 경계
- [x] `src/styles.css`: 전역 element 규칙을 경계 밖으로 한정
- [x] `src/ui/NotFoundState.tsx`, `src/App.tsx`: 404 화면 전환
- [x] `tests/astryx-foundation.test.mjs`: 토큰, 경계, 404 렌더링

## 다음 화면 (순서 사용자 확인 2026-11-11)

각 항목은 별도 변경이며 390/768/1440, 키보드 focus, 44px 터치 영역을 확인한다.

- [x] 로그인: `src/features/auth/**`, `login.css` (비로그인 마이페이지의 같은 카드 포함)
- [ ] 크레딧/지갑: `src/features/wallet/**`, `src/features/credits/**`
- [ ] 마이페이지/페르소나: `src/features/user/**`, `discover/account/**`
- [ ] 스튜디오: `src/features/studio/**`
- [ ] 공통 셸: `ReaderLayout`, 사이드바/상단/하단 메뉴 (`AppShell`, `SideNav`, `TopNav`, `MobileNav`)
- [ ] 탐색/작품 상세: `src/features/discover/**`
- [ ] 대화: `src/features/chat/**` (Astryx `Chat`, `Markdown` 검토)
- [ ] 전체 전환 후 `reset.css` 도입과 `src/ui`·전역 element 규칙 제거

## 확인된 한계

- 404와 로그인 외 화면은 전환하지 않았다.
- Astryx `reset.css`는 Vite 변환으로 `[data-astryx-theme]` 범위에만 적용한다(`vite.config.ts`의 `scope-astryx-reset`). 전체 전환 후 이 변환을 지운다.
- 앱 chunk에 `astryx.css`(약 269KB, 압축 전)가 추가된다. 전환 완료 전까지 기존 CSS와 함께 실린다.
- Astryx는 Beta(0.7.x)다. 업그레이드 후 테마를 다시 빌드한다.
