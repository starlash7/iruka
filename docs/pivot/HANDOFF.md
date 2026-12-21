# 피봇 정리 인수인계 — 2026-10-14

최신 제품 범위는 [CURRENT_SCOPE.md](CURRENT_SCOPE.md)다. 이번 구현은 원문 Wave 01
정리와 최소 로그인/계정 앱이다. 새 탐색/제작/대화 화면과 크레딧/장부 엔진은 미구현이다.

## 변경·제거·재사용

| 분류 | 내용과 참조 확인 |
|---|---|
| 앱/라우트 변경 | App → AuthActions → PrivyAuthActions → AccountView만 남김. `/`, `/account`, 404. 한국어 기본. `/#brand-kit` 보존 |
| 인증 재사용 | Privy provider/usePrivy/useLogin 기반 재사용. 계정 표시를 wallet readiness/주소에서 분리. Google + 이메일 OTP, 양 체인의 자동 지갑 생성 off |
| 상품 코드 제거 | 이전 App의 Vending/Vault/Marketplace/Reveal import 묶음, pack/card/inventory 데이터, pull/pending/receipt/local collection 모듈과 전용 CSS/테스트 제거 |
| 지갑 기능 제거 | AccountPage → funding/deposit/withdraw/balance/transfer/NetworkSelector/ProfileMenu 연결과 walletConnection 제거. 이전 localStorage를 읽거나 지우지 않음 |
| 운영 코드 제거 | api/giwa, api/monad → server Keeper/recovery/manifest/lease → scripts/contracts 참조 묶음 제거. Vercel 함수 includeFiles/cron과 Foundry CI 제거 |
| 환경/빌드 변경 | 기존 배치 배포 주소/키 예시와 Monad build gate 제거. Privy 식별자 및 다음 단계 서버 placeholder만 유지. SPA 직접 경로 fallback, 기존 보안 헤더 유지 |
| 브랜드 재사용 | public/brand 전체, public/iruka-logo.png, BrandKitView와 전용 CSS. 기존 UI와 별개로 로고/브랜드 다운로드 보존 |
| 자산 제거 | src/assets의 상품/아이돌/마켓 이미지와 public/assets의 카드·지갑·상품 아이콘 제거. 런타임 import 및 정적 경로 참조가 제거된 후 삭제 |
| 체인 참고 보존 | src/giwaChain.ts, viem만 보존. 앱/provider에서 체인 RPC를 호출하지 않음. 기존 Keeper lease 패턴은 archive의 비실행 Markdown 참고로 보존 |
| 의존성 제거 | 직접 @react-three/*, @solana-program/*, @solana/kit, three, gsap, @vercel/blob, border-beam 제거. React/Privy/lucide/viem과 기존 build 도구 유지 |
| 문서 보존 | 기존 docs 63개 전부 docs/archive/tcg/docs로 바이트 동일 이동. 과거 root rules/README/Foundry config, 의사결정 및 eval 보존. ZIP Markdown 13개 바이트 동일 보관 |
| 규칙 갱신 | AGENTS/CLAUDE/design/sprint/FEATURE_MAP/README/Mintlify overview를 최신 범위에 맞춤. 원문과 archive가 현행 지시로 적용되지 않도록 명시 |

삭제 직전 import inventory는 `.context/pre-pivot-imports.json`(198개 원본 코드/테스트 파일),
삭제 목록은 `.context/removed-files.txt`에 있다. 원본 코드는 Git `89c4596`에서 확인 가능하다.
삭제된 테스트는 위 제거 기능의 동작/소스 형태에 묶여 있었다. 현재 테스트는 계정 상태,
인증 어댑터 호출, 라우트, 보안/배포 설정, 브랜드 자산/토큰, 독립 GIWA 정의를 검증한다.

Privy의 전이 의존성에는 지갑/Solana 모듈이 남아 있다. 직접 의존성 제거가 SDK 내부
패키지 제거를 뜻하지 않는다. 앱은 이 기능을 호출하거나 이용 조건으로 두지 않는다.

## 검증

아래 결과는 로컬 코드 검증이다. 실제 인증 공급자 완료나 원격 배포 증거가 아니다.
최종 명령/화면 결과는 이 문서의 후속 검증 기록에 남긴다.

## 다음 작업 주의사항

- ZIP 02를 그대로 실행하지 않는다. SIWE/wallet-link, 19/성인인증, 유료상품/결제/
  환불/정산/신고관리 스키마와 어댑터를 제외하고 최소 users/works/chats/무료원장을 설계한다.
- `user.id`(Privy DID)를 서버 검증 토큰에서 얻어 계정을 매핑한다. 지금은 브라우저 세션
  표시만 있으며 DB users upsert, 자체 세션 API, 토큰 검증 서버는 없다.
- Privy dashboard Google/Email, allowed origins, 선택적 client ID 설정이 필요하다.
  Google 로그인과 이메일 OTP를 각각 실제 계정으로 수동 검증해야 한다.
  Google 계정에 별도 email 링크나 지갑 주소를 필수로 요구하지 않는다.
- 무료 크레딧 지급량/주기/차감량은 미결정. 서버 트랜잭션/멱등키/동시 차감/실패
  보상부터 정의한다. 원문의 유료 재화 가격을 기본값으로 사용하지 않는다.
- 기존 GIWA pack 주소는 새 ledger anchor 주소가 아니다. DB append-only 원장,
  checkpoint/proof/재시도 및 개인정보 경계부터 검증한다. 배포/실거래는 별도 승인.
- 새 채팅의 비공개 프롬프트/키워드북/숨김 시작 상황을 공개 API로 노출하지 않는다.
  콘텐츠 안전/입출력 제한은 후속 작업에서 정의하되 성인 콘텐츠를 열지 않는다.
- 로컬/브라우저 fixture는 테스트 파일에서만 사용했다. 앱에 mock 로그인 우회는 없다.
- `vercel.json`의 `git.deploymentEnabled=false`는 자동 배포를 끈다. 다음 실제 배포는
  사용자 승인 후 이 설정을 재검토한다. 기존 원격 서비스/cron은 이 PR만으로 중단되지 않는다.
- 기존 CSP/보안 헤더를 유지했고 불필요한 체인/지갑 endpoint만 제거했다. 새 API,
  스토리지 도입 시 필요한 origin만 추가하고 실제 OAuth/CSP 검증을 별도로 한다.

## 확인한 외부 문서

- [Privy 인증](https://docs.privy.io/authentication): Google/이메일 인증 범위 확인.
  현재 설치 SDK 타입으로 loginMethods와 createOnLogin off 구성을 확인했다.
- [Vercel Git 배포 설정](https://vercel.com/docs/project-configuration/git-configuration#git.deploymentenabled):
  자동 배포 비활성화 설정 확인. 배포는 실행하지 않았다.

## 최종 로컬 검증 기록

환경: Node 24.14.0 / npm 11.9.0, 현재 Conductor worktree와 브랜치 유지.

| 명령/검사 | 실제 결과 |
|---|---|
| 정리 전 `npm test` | 424 passed, 0 failed (기준 상태) |
| 새 계정 테스트 최초 실행 | privyConfig 미구현으로 실패 확인 후 구현 |
| `npm ci --no-audit --no-fund` | exit 0, 765 packages 설치. 기존 직접 의존성 제거 후 102 packages 감소 |
| `npm test` | 16 passed, 0 failed. 계정 상태 8, 경로/경계 5, 실제 SDK 어댑터 콜백 3 |
| `npm run build` | exit 0, TypeScript + Vite 빌드 성공 |
| `VITE_PRIVY_APP_ID=build-only-public-placeholder npm run build -- --outDir .context/configured-build` | exit 0. SDK 포함 구성도 타입/번들 성공. 가짜 public ID는 빌드만 사용, 공급자 호출 안 함 |
| `node .context/browser-check.mjs` | 1440×1000 / 390×844에서 홈·계정·404·새로고침·이동·Brand Kit 통과. overflow/page error/외부 요청 0 |
| `node .context/auth-browser-check.mjs` | 1440×1000 / 360×800에서 SDK 테스트 더블로 ready/login/error/Google·이메일 계정/logout pending/failure/retry/키보드 동작 통과. page error 0 |
| ZIP 바이트 비교 | 원본 Markdown 13/13 동일 |
| 과거 docs 바이트 비교 | 기존 tracked docs 63/63 archive에 동일 보존. 기존 root README도 ORIGINAL-README.md로 별도 보존 |
| 상대 import 검사 | src의 끊어진 상대 import 0 |
| 활성 기능 검색 | src에서 monad/vending/vault/pack-reveal/IrukaPackBatch 0. solana 한 곳은 SDK 자동 생성 off 설정 |
| `git diff --check` | 오류 0 |
| 비밀 패턴 검사 | 추가/현존 텍스트의 private key·API token 패턴 0. .env/.context는 커밋 대상 제외 |
| 수동 지침 평가 | docs/archive/evals/2026-10-14-pivot.md의 7개 입력에 대한 관찰 기록 완료 |
| 독립 읽기 전용 리뷰 | 루트 README 보존 누락 1건 발견 후 수정; 그 외 지적 없음 |

스크린샷은 `.context/pivot-desktop-home.png`, `pivot-mobile-account.png`,
`pivot-desktop-account-fixture.png`, `pivot-mobile-account-fixture.png` 및 brand/404
파일로 보관했다. fixture 스크린샷의 계정은 합성 테스트 데이터이며 실제 인증 증거가 아니다.

빌드에는 SDK 전이 패키지의 기존 Rollup annotation 경고가 있다. Privy 설정 포함
빌드는 SDK의 큰 chunk 경고(최대 app-main 약 2.32 MB, gzip 약 687 KB)도 있다.
이번 범위에서는 SDK 교체나 번들 구조 최적화를 추가하지 않았다.

실제 Google OAuth·메일 OTP 완료, 배포된 호스트의 CSP/직접 경로, 서버 인증,
무료 크레딧, GIWA 앵커링은 검증하지 않았다. 배포/유료 API/체인 쓰기 호출은 하지 않았다.

## 전달

구현 커밋: `d86bb2b`. 현재 브랜치 `starlash7/iruka-ai`에 push하고
[draft PR #8](https://github.com/starlash7/iruka/pull/8)을 `main` 대상으로 작성했다.
브랜치 변경/직접 main push/merge/배포는 하지 않았다. PR 생성 시 GitHub verify는
실행 중이었으며 원격 CI 상태는 PR에서 확인한다. 로컬 검증 결과와 구분한다.

## 후속 공통 기반

01 이후 Wave 02의 별도 인계는 [FOUNDATION_HANDOFF.md](FOUNDATION_HANDOFF.md)다.
위 01 검증 기록은 유지하며 현재 기능/제한과 구분한다.

## 2026-10-15 후속 통합 준비

기준 8ada036 및 Docs b7f750e 이후 원격 상태를 확인했다. A/B/D의 기존 PR
구현은 이미 통합된 조상 커밋이며 새 후속 handoff는 아직 원격에 없었다.
C 페르소나의 새 원격 PR도 확인되지 않았다. 로컬 진행 여부는 판단하지 않는다.

공통 규칙을 핑크·스토리 중심, 내부 mode 보존, 선택적 지갑, 구현된 테스트
크레딧, 앵커링 보류로 통일했다. 과거 Wave 지침은 역사 기록으로 표시했다.
파일 소유권·검증 순서는 ../../plans/integration-next.md,
기존 계약·요청 형식은 handoffs/integration.md,
미해결 입력은 ../../decisions/2026-10-15-integration.md에 기록했다.

이번 변경은 지침·인계 문서만 포함한다. 앱/API/DB/패키지와 A–D 소유 파일은
수정하지 않았고 Docs PR도 임의 병합하지 않았다. 메시지 자동 전달은 하지 않았다.
실제 OAuth/메일·원격 DB·유료 모델·운영 작업자·시각 흐름은 이번에 재검증하지
않았다. 이전 로컬 테스트 증거와 구분하며 후속 통합 시 다시 확인한다.

검증: npm test 128/128 통과, npm run build 통과, git diff --check 통과.
빌드는 기존 큰 번들/Privy 주석 경고, 테스트는 Vite HMR 포트 24678 사용 중
경고를 출력했으나 종료 코드는 0이었다. 다른 실행 프로세스는 중지하지 않았다.

## 2026-10-15 작품 중심 탐색 후속
8ada036 통합 기반의 홈/검색/태그/랭킹/상세 변경과 실제 API/fixture 검증을
[탐색 UI 인계](handoffs/discovery-ui.md)에 기록했다. 전체 테스트 134/134 및 빌드 통과.
## Docs 개편 — 2026-10-15

8ada036을 starlash7/iruka-docs에 fast-forward한 뒤 한국어 16페이지/5개 메뉴,
핑크 로고·모바일 표, 이전 URL 13개 전환 안내를 작성했다. 앱/공통 지침은 수정하지 않았다.
`npm test` 128/128, `npm run build`, Mintlify validate/broken-links 통과.
로컬 17경로 200, 13리디렉션 307, archive 404; desktop/390px 표·코드·메뉴 확인.
검색 결과는 CLI 로그인 요구로 미검증. SEO/robots 및 원격 공개/인증 설정을 변경하지 않았다.
상세 근거·제한: [DOCS_VERIFICATION.md](DOCS_VERIFICATION.md).
공통 규칙의 옛 블루/인증/지갑/크레딧 범위 모순은
[Docs 결정 기록](../../decisions/2026-10-15-docs.md)에 통합 담당용으로 남겼다.

Docs 구현 커밋 `ff07fb3`, [Draft PR #15](https://github.com/starlash7/iruka/pull/15).
대상은 `starlash7/clone-repo`이며 현재 체크아웃은 `starlash7/iruka-docs`다.

후속 승인으로 스토리 중심 소개·통합 작품 탐색·캐릭터 대화 지원 방향을 Docs에 반영했다.
`캐릭터·스토리 모드` 메뉴를 `캐릭터와 이야기`로 교체하고 이전 주소를 리디렉션한다.
앱의 모드 필터/선택/발행 조건은 현재 동작으로 남기고 화면 정리는 계획으로 구분했다.
재검증: 테스트 128/128, 빌드, Mintlify validate/broken-links 통과. 시각 검증은 재실행하지 않음.

## 2026-10-15 A–D 후속 구현 통합

현재 브랜치 starlash7/clone-repo 유지. A 4fb5391, B a1eca8d, C ecba192,
D 7a0ae58, Docs b7f750e를 검토하고 순차 통합했다. HANDOFF 충돌은 양쪽
기록을 보존해 해결했다. 각 담당의 초기 제한 사항은 당시 기록으로 남긴다.

공통 연결 수정:
- 페르소나 PATCH/DELETE, 0004 soft-delete 마이그레이션, 소유권 검사.
  삭제한 페르소나는 새 선택에서 제외하고 기존 대화의 스냅샷은 유지한다.
- ProductOptions 이미지 저장소 주입, 로컬 dev 파일 저장, Reader/Studio
  인증 이미지 로더 통일. 토큰을 외부 이미지 주소로 전송하지 않는다.
- 등록된 내부 이미지가 대화 후처리에서 누락되던 경로를 허용 목록으로 수정.
- 만료 요청 복구와 요약 호출 분리. runSummaries 기본 off, 유료 호출 미실행.
- 390px 공통 헤더 줄바꿈 수정. Docs의 페르소나·제작·이미지·모델 상태 갱신.

검증: npm test 169 passed / 0 failed, npm run build 종료 0,
git diff --check 통과. 기존 Privy 주석/약 2.43MB app-main 번들 경고는 남는다.
Docs 메뉴 16개, 리디렉션 14개, 내부 링크 목적지 정적 검사 통과.
이번 문구 변경 후 Mintlify 프리뷰·원격 검색·공개 제한은 재검증하지 않았다.

브라우저 390/768/1440: 탐색·상세·랭킹·제작 경로·대화 시작·응답·새로고침
복구에서 가로 넘침과 런타임 오류 없음. .context/integration-*.png에 기록.
인증은 테스트 전송/검증기이며 실제 Google/OTP 완료 증거가 아니다.
추가 브라우저 검사도 같은 세 화면 너비에서 통과: 실제 로컬 API를 통한
페르소나 생성·수정·선택·삭제, 삭제 후 기존 대화 열기, 인증 PNG를 응답 직후와
새로고침 후 표시. 모달 키보드 이동 확인. 최초 하네스는 getByLabel의 정확한
일치 선택자로 타임아웃했으나 접근성 트리의 이름은 정상임을 확인하고 역할 기반
선택자로 수정했다. 기능 실패로 숨기거나 실제 OAuth로 표시하지 않는다.

실제 OAuth/메일/지갑 승인, 원격 PostgreSQL, 유료 모델 품질·안전 정책,
원격 이미지 저장소, 배포 API·상시 작업자는 미검증 또는 미설정이다.
운영 결정 목록은 decisions/2026-10-15-integration.md에 기록했다.
main push/merge·배포·유료 호출 없음. 다른 작업자 workspace는 편집하지 않았다.
Docs 담당 반영 목록은 handoffs/integration.md와 plans/integration-next.md에
남겼으며 별도 메시지가 전달됐다고 가정하지 않는다.

## 2026-10-15 버튼·푸터 후속

사용자 요청으로 핑크 버튼의 흰색 상단 경계와 중복 호버 그림자를 정리했다.
기본·호버에서 같은 1px 테두리를 유지하고 키보드 포커스와 disabled 상태를 보존한다.
과거 89c4596의 푸터 로고/링크 열/파도 구도를 복원하되 현재 서비스 링크만 사용한다.
파도 SVG의 기존 경로는 유지하고 색상만 #F2B8CE로 변경했다. 채팅에는 넣지 않는다.

검증: npm test 170/170, npm run build 종료 0, git diff --check 통과.
390/768/1440px에서 버튼 기본·hover·focus, reduced-motion, 푸터 1개,
가로 넘침 없음·브라우저 오류 없음 확인. .context/footer-*.png와 buttons-hover-*.png.
기존 Privy 번들 경고는 남아 있다. 로그인·API·배포 설정은 변경하지 않았다.

## 2026-10-15 계정·제작 공통 레이아웃

App의 이전 app-shell 분기를 ReaderLayout으로 연결했다. 계정, 스튜디오/편집,
페르소나, 크레딧, 404에서도 기존 탐색 헤더·최근 대화 사이드바·핑크 푸터를 사용한다.
페이지 외곽의 중복 카드 테두리와 여백만 제거했으며 내부 기능과 인증은 변경하지 않았다.
대화방의 전용 헤더 및 푸터 없는 구성은 유지한다.

회귀 테스트에서 기존 분기의 실패를 확인한 뒤 수정했다. 전체 라우트의 단일 main,
단일 사이드바, 헤더/푸터 수를 검증했다. npm test 170/170, npm run build 종료 0,
git diff --check 통과. 기존 번들 크기 경고 유지. 사용자의 브라우저 탭 전환과
검수 조작이 겹쳐 desktop/mobile 시각·키보드 검수는 미완료다. 배포하지 않았다.

## 2026-10-15 마이페이지 프로필

- /account에 프로필 이미지·닉네임·자기소개 편집, 저장·취소, 사진 삭제를 추가했다.
- 내 작품/최근 대화/페르소나/크레딧 링크와 기존 계정·지갑 설정을 분리했다.
- GET/PUT /api/me/profile은 검증된 본인만 접근하며 0005 user_profiles에 저장한다.
  Google 정보나 이메일은 프로필 데이터로 복사하지 않는다. 공개 프로필 API는 없다.
- 사진은 브라우저에서 중앙 정사각형 512px로 변환하고 서버에서 PNG를 재검증한다.
  저장 전 이미지는 미리보기일 뿐이며 취소 시 서버에 반영되지 않는다.
- 헤더는 서버 프로필을 조회하며 저장 이벤트 후 갱신한다. 브라우저 영구 캐시 없음.
- 로컬 API 8791을 기존 DB 경로 그대로 재시작해 마이그레이션을 적용했다.

검증: 신규 API 회귀 테스트의 404 실패를 확인한 뒤 구현했다. 본인 저장/재조회,
계정 격리, 미인증 401, 필드 제한, PNG 저장/삭제·위조/크기 초과 거부, SSR 편집
폼/헤더 검사 포함 npm test 172/172 통과. npm run build 종료 0; 기존 번들 경고 유지.
실제 Privy 로그인 상태의 프로필 저장/재로그인, 업로드·취소·키보드 및
390/768/1440px 시각 검수는 공유 브라우저 사용과 겹쳐 미완료다.
원격 DB 마이그레이션·배포·유료 호출은 하지 않았다.

## 2026-10-30 Reader UX first batch

- Approved reference audit: plans/reader-ux-reference-audit.md. Existing white/pink
  tokens and shared navigation retained; no competitor assets copied.
- Discovery adds filter reset, noninteractive loading grid and an unavailable-work
  explanation. Mobile work detail uses a single column.
- Chat explains pending/model/credit conditions, aligns regenerate eligibility with
  the handler and displays edit/delete failures inside the active modal.
- Studio exposes missing publish requirements and distinguishes the current draft
  from the confirmed public version; public-work link uses the published work ID.
- No API contracts, database, payment, model policy or authentication bypass changed.

Verification: focused tests first failed for the missing behavior, then passed.
Final integrated npm test: 192/192; npm run build: exit 0 with existing chunk-size
warning; git diff --check passed. Review caught section-only readiness focus;
exact-control focus was added, tested and re-reviewed. Its authenticated browser
flow remains unverified.
Ego lite TaskSpace 32 used isolated local fixture components for search, chat model
unavailability and publication notices at 390/768/1440px: no horizontal overflow.
Search reset keyboard focus was visible. Screenshots/harness stay in .context only.
The fixture is not proof of live auth, model calls, save/publish or credit settlement.

Local app: http://localhost:5173, API 8791 with the existing integration-dev-db.
Actual signed-in API requests currently report missing server Privy configuration;
real OAuth-to-publish/chat remains unverified. No credentials were changed or bypassed.
Deferred contract/identity work is listed in plans/reader-ux-first-batch.md.

## 2026-10-30 Visible homepage redesign

- Home now uses a compact sidebar/header search, original Iruka image masthead,
  discovery/ranking/search navigation, real work tags and a responsive poster grid.
  White/pink controls, account actions and the existing footer are preserved.
- Manual featured slides accept published works with usable covers only. The
  current local database contains two published works with no covers: explicit
  missing-cover tiles appear instead of fabricated artwork or activity.
- Public list/ranking/detail reads no longer request a private access token.
  All private calls still require authentication; server public projections and
  unpublished-work isolation are covered by regression tests.
- npm test: 202/202 passed. npm run build: exit 0, existing bundle-size warning.
  git diff --check passed. Independent static review reported no scoped findings.
- Ego lite TaskSpace 35 checked the actual localhost:5173 homepage at
  390/768/1440/2560px without horizontal overflow, visible keyboard search focus,
  and a real Korean search returning the matching work. Screenshots are in
  .context/home-final-*.png. Multi-slide behavior is component-tested only because
  the actual works have no covers. No autoplay or motion was added.
- Local private recent chats still report missing server Privy configuration.
  Real OAuth-to-chat/publish is not validated; no authentication bypass, remote
  service changes, paid calls, main merge or deployment were performed.

## 2026-10-31 Account and work-detail reference follow-up

- Baseline is integration `061c630` from PR #14. The new feature branch retains
  that complete story-platform history; `main` remains the historical TCG tree.
- Reused the approved reference audit and read-only signed-in Crack profile/menu
  and Uummai menu observations. No competitor account data, artwork or content
  was copied; restricted detail views were not unlocked or configured.
- My Page uses a compact responsive profile card and activity destinations.
  Profile failures retain those links, and a refresh failure retains the same
  user's last loaded profile. Login identity/settings are separated from the
  saved profile; optional wallets and conversation library remain available.
- Work detail adds anchors for existing public sections and one mobile start
  action above the navigation. Missing artwork remains explicitly absent.
- Start options wait for authenticated readiness. Login cancellation/retry
  returns to the same sheet/work without header-triggered reloads. The native
  dialog releases its top layer for the SDK portal; closing the sheet restores
  focus to the original start button. Existing development fixtures stay explicit.

Verification (Node 24.14.0 via `npm exec --package=node@24.14.0`):

- Existing-lockfile `npm ci --no-audit --no-fund`: passed.
- Baseline `npm test`: 202/202. New focused tests first failed in five cases.
- Final `npm test`: 208 passed, 0 failed/skipped; `npm run build`: exit 0.
  Existing Privy annotation and large-chunk warnings remain. `git diff --check`
  passed. No dependency, API, database or model-policy changes.
- Ego lite TaskSpace 4: original components with a labelled local auth/HTTP
  fixture, profile and work detail at 390/768/1440px, measured horizontal
  overflow 0 and no mobile CTA/navigation overlap. Screenshots inspected.
- Profile: failed save retains draft, successful save updates header, refresh
  error retains saved data, initial error retains four activity destinations,
  retry recovers, cancel restores focus. Long 30-character nickname and long
  bio fit at 390px; editor actions are usable after normal vertical scrolling.
- Start sheet: no private option reads before login/cancellation; SDK portal
  is not blocked by a native modal; retry and success keep the same page/work.
  390px options dialog has no horizontal overflow; Tab stays inside and Escape
  restores the start button. Fixture pages reported no runtime errors.

Private artifacts: `.context/reader-{mypage,work}-{390,768,1440}.png`,
`reader-start-390.png`, `reader-profile-editor-390.png`, and
`reader-account-work-{tests,build}-final.log`. The screenshots use synthetic data
and say so. These checks do not prove real Privy OAuth/OTP, production profile
persistence, remote DB, model output or paid credit settlement. No production
authentication bypass, paid call, chain transaction, main merge or deployment.
## 2026-10-31 Reader library, search and image-code expansion

- Work detail separates Continue (latest activity for that exact work) and New
  conversation. New retains opening/persona/model selection. Auth restoration and
  signed-out states do not mount private conversation/favorite requests.
- Private library supports custom titles, 50-row pages, folder create/rename/delete,
  moving chats and confirmed chat deletion. Deleting a folder keeps its chats
  unfiled. Mutations preserve the pinned version/persona; pending chat deletion
  remains 409. Errors stay in the dialog, retry preserves input, and Escape/save
  restore useful keyboard focus.
- Search highlights literal text on the selected loaded message path, navigates
  matching messages and never generates a response. Font size (14–24px) and line
  spacing are bounded device preferences; denied storage remains usable.
- Home/search/tag retain filters while loading another 60 works, prevent duplicate
  requests/rows, ignore obsolete responses, and keep previous cards on failure.
  Private favorites have an authenticated `/favorites` destination from My Page
  and the profile menu. Only publicly published works appear there.
- `showCreator` is an explicit Studio publishing choice, false for existing works.
  Public DTOs expose the saved nickname only when opted in; private profile fields
  and hidden prompts remain excluded.
- Named image-code slots now upload/replace real files and bind the returned
  immutable asset revision to the draft. Existing published and pinned images
  survive replacements; hash-equal retries reuse the latest asset. Different
  stale uploads fail with 409. The existing 200-record work cap includes history.
- Additive migrations: foundation `0006_reader_library.sql`, Studio
  `0201_asset_versions.sql`. Product migrations, clients, explicit development
  adapters, feature/API map and user documentation are updated together.

Verification (Node 24.14.0 through npm exec):

- Final `npm test`: **216 passed, 0 failed/skipped**. `npm run build`: **exit 0**;
  existing Privy annotation and large-chunk warnings remain. `git diff --check`
  passed. Logs: `.context/reader-expansion-{tests,build}-final.log`.
- Real local handler/DB tests cover anonymous/cross-user rejection, invalid names,
  folder uniqueness/moves/deletion, recent activity and exact-work filtering,
  pending deletion, opt-in/withdrawn author disclosure, private/hidden favorites,
  60+ paging, repeatable upgrades and immutable code image access/replacement.
  UI regressions cover literal/XSS-safe search, reading/storage denial, dialogs,
  private-client tokens and auth readiness. Earlier failures from migration counts
  and an incorrect test MIME assumption were corrected before the final run.
- Ego lite TaskSpace 17 used the real product handlers and local PGlite database,
  injected test authentication and the deterministic local model. Six routes at
  **390/768/1440px** had no horizontal overflow or runtime errors; work CTAs did
  not overlap mobile navigation. Responsive measurements are in
  `.context/reader-expansion-responsive.json`.
- Browser: rename/move/folder CRUD and confirmed chat deletion; failed save retains
  input and retry succeeds; folder deletion preserves conversations; Escape and
  successful save restore focus. Signed-out work detail issued only its public
  work read, and signed-out chat did not mount the private chat room.
- Search moved between two matching messages, font/spacing survived reload, and
  the mobile composer stayed within the 844px viewport. Discovery retained 60
  cards after an injected failure and reached **65 distinct cards** on retry.
  Saved works displayed the opted-in creator name. Code upload/replacement saved
  immutable revisions while retaining the original published version; interrupted
  upload retains its local file/preview for retry.

Inspected private screenshots: `.context/reader-library-{desktop,mobile}.png`,
`reader-work-continue-mobile.png`, `reader-search-mobile.png`,
`reader-code-upload-{desktop,mobile}.png`, `reader-favorites-desktop.png`.
These contain synthetic local data and approved original Iruka image assets.
Real Privy OAuth/OTP, remote PostgreSQL, production image storage and live LLM
generation remain unverified. No paid provider call, chain transaction,
deployment or main merge was performed. Draft delivery remains PR #19 against
the story-platform integration branch, since `main` is still the historical tree.
## 2026-10-31 Visual story experience and original artwork

User explicitly excluded actual DB and real login verification. This change uses
automatic isolated tests and a labelled, in-memory HTTP/auth UI fixture. No user
DB, real OAuth flow, remote storage, paid model or deployment was exercised.

- Reviewed the reference audit and original `starlash7/crack` artwork at
  `58545d092ffef20d1b44e6d8ada6ee5e001fd310`. Deliver 24 byte-identical public
  covers/portraits/intro/opening files and five adopted private Chaeri reactions.
  Manifests record source, role, bytes and SHA-256. Unadopted cards/reactions and
  spoiler scenes are excluded. Evidence: seed/ARTWORK.md and the archived
  reference selection record. Source worktrees were not changed.
- Public introduction/gallery/opening artwork, public character captions, safe
  inline image-code rendering and accessible enlargement are shared with Studio
  preview. A duplicate opening thumbnail is suppressed when the same image is
  already present inline. Public image reads do not depend on login tokens.
- Discovery preserves full poster artwork with a separate featured poster and
  ambient banner. Detail tags collapse after four items, and long copy wraps.
- Chat uses portraits from its pinned work version, image enlargement and parsed
  status cards with a complete text fallback. Private reactions stay outside
  public/ and pass normal media authorization. Hash-verified bundled WebP is
  served as image/webp; ordinary uploads retain normalized PNG validation.
- Studio list has cover thumbnails, published/draft filters, name search and
  modification dates. Removed the duplicate full account/wallet screen from its
  toolbar. Compact readiness/sign-in guidance prevents mounting private editor
  state for restoring or anonymous sessions; optional wallet/account destinations
  remain intact. This is code/fixture coverage, not actual login verification.
- Image management includes thumbnail overview, code/description search, usage
  filters, per-file batch progress/retry (20 files), public gallery selection,
  cover/character/opening placement and gallery ordering/descriptions/removal.
  Replacement updates current draft references while preserving earlier versions.
  Hidden tabs/offscreen private images defer their network requests.
- JSON presentation contracts are validated/projected and owned-image bindings
  checked. No new DB schema migration or package dependency is required.
- Existing seed work.json files/hashes are untouched. The explicit local
  `scripts/seed/attach-artwork.ts --development` command refuses source mismatch
  or edited drafts, adds new publications and is repeatable. It was tested only
  against temporary test databases, and was **not run on the user's actual DB**.

Verification:

- Node 24.14.0: npm test **227 passed, 0 failed/skipped**; npm run build **exit 0**.
  Existing Privy annotation and chunk-size warnings remain. git diff --check
  passed. Final logs: `.context/visual-story-{tests,build}-final.log`.
- New regressions cover all 29 hashes, safe public projection, private WebP MIME
  and pinned access, seed attachment/rollback/idempotency, XSS-safe previews,
  name-matched portraits, structured/text status, current-draft asset rebinding,
  compact Studio auth gating and tokenless public image reads.
- Final static-path review reproduced a Vite development-server bypass: raw seed
  images/manuscripts were directly served. Vite fs.deny now blocks seed/** while
  preserving its default secret/key exclusions. A red/green HTTP regression
  verifies public artwork 200 and both raw and /@fs private seed paths 403.
- Ego lite TaskSpace 19: six routes at **390/768/1440px**, 18 measurements, zero
  horizontal overflow, CTA/nav overlap or runtime errors. Mobile composer bottom
  was 844px at an 844px viewport. See visual-story-responsive.json in .context.
- Native enlargement and original-size scrolling stayed within the page;
  Escape restored the triggering image control. Work detail had six gallery
  images/six portraits and one opening image, without raw image codes or private
  reaction codes. The 24 public files and five private reactions were inspected.
- Studio filters/search, two-file batch success, injected second-file failure and
  failed-file-only retry, gallery/intro selection and image replacement succeeded.
  Replacement retained the earlier published gallery. Hidden editor tabs issued
  zero private-media requests; selecting a reaction loaded its 1536x1024 WebP.
- Screenshots inspected under .context: visual-home-{390,1440}, visual-work-
  {390,1440}, visual-gallery-390, visual-chat-{390,1440}, visual-studio-list-1440,
  visual-studio-images-{390,1440}, visual-original-assets-review and
  visual-private-reactions-1440 (all .png). They use approved story art and an
  explicitly synthetic session. No competitor account screenshot is delivered.

Separate later planning items remain the drama/video/BGM engine and executable
creator JSX/HTML. This delivery completes the normal reader/creator visual flow;
it does not claim those separate runtime systems or operational readiness.


## 2026-11-01 전체 UI 디테일 및 신규 제품 일러스트

사용자 요청에 따라 실제 DB·로그인 검증을 제외한 UI/UX 전반을 점검·수정했다.
스펙: `docs/superpowers/specs/2026-11-01-ui-detail-polish.md`, 실행 체크리스트:
`plans/ui-detail-polish.md`, 결정: `decisions/2026-11-01-ui-detail-polish.md`.

변경:

- 화면마다 달랐던 셸 너비·타이포·여백·카드·버튼 효과를 통일했다. 반복된 상단
  탐색 탭 대신 현재 위치를 표시하고, 사이드바에 찜 보관함을 추가했다. 선택적
  네트워크 메뉴는 계정 영역에 보존했다. 버튼의 반복 광택 애니메이션을 정리했다.
- 홈 첫 배너에 원본 책/문 일러스트를 제작해 적용했다. 작품 배너는 읽을 수 있는
  밝은 배경과 별도 표지를 쓰며, 두 작품 이하일 때 데스크톱 카드가 빈 열을 남기지
  않도록 표지+소개 카드로 표시한다. 이어하기에 작품 썸네일과 제작 진입을 적용했다.
- 작품·검색·대화 빈 상태용 SVG 3개를 직접 작성했다. 빈 찜/대화 보관함에서
  탐색으로 돌아갈 수 있다. 생성 도구·최종 프롬프트·파일 경로·해시는
  `docs/assets/ui-illustrations.md`에 기록했다. 기존 원본 작품 29개·로고는 유지했다.
- 상세의 표지·작품 정보·태그·소개/갤러리/인물/시작 장면 크기와 여백을 정리했다.
  소개 이미지의 최대 표시 높이를 제한하면서 원본 확대를 유지한다. 모바일 CTA와
  정보 내비게이션을 확인했다. 채팅의 마지막 메시지 상태 카드를 기본으로 펼친다.
- 대화 보관함에 표지와 관리 아이콘을 연결했다. 실제 크레딧 라우트의 잔액 카드·
  사용 내역·빈 상태를 정리했다. 마이페이지는 동일한 셸/버튼을 사용한다. 페르소나
  비로그인 상태의 전체 계정·지갑 중복 화면을 공통 안내로 교체했다.
- 스튜디오 새 작품 동작을 제목 옆으로 옮기고 목록 필터·썸네일·상태를 정리했다.
  편집 화면은 고정 저장 바, 접어 확인하는 초안/발행 안내, 데스크톱 표지 별도 열을 쓴다. 필수 입력이 남으면 발행 안내를 펼친다.
  이미지 도구는 전용 탭으로 분리했다. 가로 탭의 선택 항목이 보이게 이동하며
  다음/이전 단계는 해당 탭에 포커스를 주고 저장 바 아래로 이동한다.
- 실제 브라우저에서 모달 입력의 React autoFocus가 숨긴 dialog에서 먼저 실행되어
  닫기 버튼에 포커스가 남는 것을 발견했다. 공통 Modal에 명시적 initialFocus를
  추가해 페르소나/폴더/메시지 수정은 입력칸, 페르소나 삭제는 취소로 진입한다.
- 320px 창에서 body 최소 너비와 스크롤바가 충돌하던 가로 넘침, 검색창의 이중
  테두리도 수정했다. 새 DB 스키마·서버 API·환경변수·의존성 변경은 없다.

검증:

- Node 24.14.0: `npm test` **227 passed, 0 failed/skipped**, `npm run build`
  **exit 0**, `git diff --check` 통과. 기존 SDK annotation/chunk-size 경고 유지.
  최종 로그: `.context/ui-polish-{tests,build}-final.log`.
- Ego lite TaskSpace 3, 명시적 인메모리 HTTP/auth UI fixture. 실제 DB 접속·OAuth
  완료·지갑 실행·모델 호출 없이 검증했다. 홈/검색/랭킹/태그/작품 2종/대화 목록/
  채팅/찜/제작 목록/편집/계정/페르소나/크레딧/404, 총 15개 경로를
  **320/390/768/1440px**에서 확인했다. 60개 측정에서 가로 넘침·CTA/하단 메뉴
  겹침·런타임 오류·확인된 이미지 로딩 실패가 없었다.
  `.context/ui-polish-responsive.json`에 측정 기록이 있다.
- 빈 상태 4곳의 전용 그래픽, 검색 API 오류와 같은 화면의 재시도 복구를 확인했다.
  비로그인 6개 경로에서는 개인 API 요청이 **0건**이었다. 이는 테스트 세션에서의
  UI 마운트 검증이며 실제 인증 성공 증거가 아니다. 기록: ui-polish-states.json.
- 모바일 편집에서 이미지 검색, 다음 단계 포커스/고정 바 간격(탭 top 약84px,
  저장 바 bottom69px), 방향키·Home/End로 가로 탭 이동을 확인했다.
- 390/1440px 이미지 확대와 시작 시트의 넘침 없음, Escape와 트리거 포커스 복귀,
  페르소나·폴더 모달 및 프로필 팝오버 Escape를 확인했다. 사용할 모델이 없는
  fixture에서는 시작 버튼이 비활성화되고 모델 선택창에도 해당 상태를 표시한다. 기록: ui-polish-keyboard.json.
- 화면 스크린샷은 `.context/ui-polish-*-{390,1440}.png`. 홈/검색/상세/채팅/보관함/
  제작 목록/편집/계정/찜/페르소나/크레딧 화면과 빈 상태, 시작 시트를 육안 검토했다.

실제 사용자 DB 및 실제 로그인 검증은 요청대로 수행하지 않았다. 이전 원본 에셋
연결 명령도 실제 DB에서 실행하지 않았다. 배포·main 병합·유료 LLM API 호출 없음.

## 2026-11-01 왼쪽 메뉴 후속 수정

- 메뉴 순서를 `홈 → 탐색 → Iruka ONLY → 랭킹 → 내 대화 → 찜한 작품 → 스튜디오가기`로 변경했다.
- 홈은 `/`, 탐색은 기존 `/search`, 스튜디오는 `/studio`에 연결했다. 선택 항목의
  옅은 핑크 배경·글자 강조를 유지하고 왼쪽 inset 선을 제거했다. 키보드 focus ring은 유지한다.
- Iruka ONLY는 기존 태그 목록 `/tags/Iruka%20ONLY`를 사용한다. 이 태그가 붙은 공개
  작품만 조회하며, 분류되지 않은 작품을 임의로 독점 작품으로 표시하지 않는다.
  전용 목록 진입 시 왼쪽 ONLY 메뉴와 상단 제목이 선택 상태에 맞춰 표시된다.
- 모바일 홈 메뉴도 홈 아이콘/이름과 선택 상태를 맞췄다. 실제 DB/로그인 검증은 제외했다.
- Node24.14.0 `npm test`: **227 passed, 0 failed/skipped**, `npm run build`: **exit0**,
  `git diff --check` 통과. 로그 `.context/sidebar-labels-{tests,build}.log`.
- Ego TaskSpace9, 인메모리 UI fixture에서 홈/탐색/ONLY/스튜디오 클릭·이동·선택 상태를 확인했다.
  활성 항목의 box-shadow none / border-left 0px / 핑크 배경을 측정했고 desktop1440/mobile390
  가로 넘침 없음. 스크린샷 `.context/sidebar-labels-1440.png`, `sidebar-only-390.png`.

## 2026-11-01 랭킹·찜한 작품 탭 제거

- 요청에 따라 왼쪽 카테고리에서 랭킹·찜한 작품을 제거했다. 현재 순서는
  홈 → 탐색 → Iruka ONLY → 내 대화 → 스튜디오가기다.
- 모바일 하단과 홈 본문의 랭킹 탭도 제거했다. 기존 작품 찜 데이터·API·마이페이지
  활동 링크와 직접 경로는 변경하지 않았다.
- `npm test`: **227 passed, 0 failed/skipped**, `npm run build`: **exit0**,
  `git diff --check` 통과. `.context/sidebar-remove-tabs-{tests,build}.log`.
- Ego TaskSpace10, DB 없는 UI fixture에서1440/390px 메뉴 항목·탭 부재·가로 넘침
  없음을 확인했다. `.context/sidebar-removed-tabs-{1440,390}.png`에 기록했다.
  실제 DB/로그인 검증·배포는 수행하지 않았다.

## 2026-11-03 로그인 레퍼런스 조사

- 사용자 요청에 따라 버블챗·에덴챗 로그인 첫 화면, 기존 계정/이메일 화면과
  버블챗 비밀번호 복구 진입을 실제로 확인했다. 뤼튼 공개 인증 포털·제타도 비교했다.
- 사용자가 명시적으로 허용한 버블챗·에덴챗만 정상 로그아웃했다. 두 사이트는 현재
  로그아웃 상태다. 크랙·베이비챗·젠잇의 기존 세션은 변경하지 않았다.
- Google 등 공급자 인증·메일/OTP 발송·가입·동의 제출·계정 변경·메시지 전송 없음.
  신규 가입 이후 단계·서버/LLM/DB 동작을 로그인 화면만 보고 추정하지 않았다.
- 공개 가능한 관찰은 `docs/archive/reference/2026-11-03-login-screen-audit.md`,
  다음 로그인/실제 연결 체크리스트는 `plans/login-integration-next.md`에 기록했다.
  앱 코드·환경변수·DB·런타임 모델 설정은 변경하지 않았다.
- Ego TaskSpace8에서 공개 로그인 화면만 .context/login-ref-* 스크린샷으로 저장했다.
  해당 화면은 시각 참고 자료이며 경쟁사 에셋을 제품에 복사하지 않았다.
- 문서 변경 후 Node24.14.0 `npm test`: **227 passed, 0 failed/skipped**,
  `npm run build`: **exit0**, 기존 SDK annotation/chunk-size 경고 유지,
  `git diff --check` 통과. `.context/login-reference-{tests,build}.log`.

## 2026-11-03 — 공통 로그인 화면과 새 로컬 환경

사용자가 조사 결과 구현과 새 환경 구성을 승인했다. `/login` 및 비로그인 마이페이지에
Google → 이메일 OTP → 선택적 지갑의 공통 흰색/핑크 패널을 구현했다. 원본 스토리 포털
일러스트와 기존 Iruka 브랜드를 사용했다. 대화/보관함/스튜디오 등 로그인 진입을 공통
경로로 연결하고, 앱 내부 `next`만 허용한다. 인증 토큰/이메일을 복귀 URL에 싣지 않는다.
작품 로그인 복귀 시 시작 창을 열고 유효한 시작 상황만 복원한다. 복귀 의도는 소모되어
새로고침마다 시작 창이 반복되지 않는다. SDK의 복원 이벤트가 페이지를 반복 reload하던
구독 구조 대신 로그인 완료 후 한 번의 이동으로 개인 화면을 새로 마운트한다.

이메일 주소/코드 폼은 자동완성·키보드 제출·초기 포커스·전송/확인 중 중복 차단,
60초 재전송 대기·이메일 변경·5회 실패 후 새 코드 요청·만료/오류 안내를 갖췄다.
서버 만료 시간을 임의로 표시하지 않는다. Google은 Privy headless OAuth, 이메일은
Privy headless OTP를 사용하고 지갑만 선택적으로 SDK 모달을 연다. 자동 지갑 생성은 off다.
약관/개인정보 원문·동의 버전은 미확정으로 남기며 가짜 동의 완료를 기록하지 않는다.

새 환경: `setup:local`은 기존 파일을 보존하며 `.env.local`을 0600으로 생성한다.
실제 워크스페이스에서 비밀값 없이 생성하고 `.context/local-db` 마이그레이션을 적용했다.
`env:check`는 값 출력 없이 앱 ID 일치/ES256 공개키/모델 설정을 진단한다. 현재 실제 Privy
설정은 미입력이라 진단 결과는 TODO/exit 1이다. 대시보드는 로그아웃 상태이며 계정 소유자
로그인이 필요하다. 절차는 `LOCAL_SETUP.md`에 기록했다.

LLM: 기존 OpenAI 어댑터를 `.context/model-runtime.ts`의 명시적 안전·크레딧 정책으로만
조합할 수 있도록 로컬 실행 경로를 연결했다. `LOCAL_LIVE_MODEL=1`과 서버 키를 모두 요구하며,
기본 비활성화, 테스트 모델과 동시 선택 금지, production/Vercel 거부다. 자동 테스트 지급 정책을
실제 모델로 복사하지 않았다. 운영 안전/한도/크레딧·원격 DB/백업/보존 정책은 미확정이다.
실제 모델/유료 API 호출·원격 DB 생성·배포·main 병합은 실행하지 않았다.

검증:

- 실제 파일 DB 재시작 후 서명된 테스트 JWT→동일 DID/프로필 복원, 다른 DID 격리, 익명 거부를 검증했다. 실제 Privy OAuth 증거와 구분한다.
- UI fixture에서 390/768/1440px 가로 넘침 0, 런타임 오류 0, 로그인 버튼 48px 이상/보조 메뉴 44px, Tab 포커스와 Enter 제출을 확인했다.
- OTP 전송 실패/잘못된 코드/5회 제한/이메일 변경/60초 이후 실제 재전송과 코드 초기화/오류 해제/성공 복귀를 확인했다. Google 취소 후 재시도·검색 복귀, 지갑 취소 후 오류 복구, 작품→로그인→시작 창 복원을 확인했다. 모두 테스트용 인증 응답이며 실제 메일 발송이나 OAuth는 실행하지 않았다.
- 실제 로컬 서버를 시작해 모델 목록 200(비활성), 익명 프로필 401, 인증 설정 없는 Bearer 요청 503을 확인했다. 실제 `/login`에서 설정 안내·버튼 비활성·가로 넘침 없음·Vite 오류 없음.
- 최종 테스트/빌드 결과는 아래 전달 기록을 따른다. 스크린샷: `.context/login-390.png`, `login-768.png`, `login-1440.png`, `login-code-error-390.png`, `login-unconfigured-1440.png`.

전달 검증(2026-11-03): Node 24.14.0, `npm test` **236 passed / 0 failed / 0 skipped**
(43.5초), `npm run build` **exit 0**, `git diff --check` 통과. 기존 Privy/SDK annotation 및
500kB chunk 경고는 유지된다. `.env.local`은 Git 제외·권한 0600임을 확인했다.
환경 진단의 TODO/exit 1은 아직 입력되지 않은 실제 Privy 앱/공개키를 정확히 가리킨다.
브라우저 Privy 대시보드는 계정 소유자의 로그인을 위해 인계했으며 실제 인증을 완료한
증거로 기록하지 않는다. 앱 등록/Google·메일/운영 DB/실제 LLM은 후속 실서비스 검증이다.

## 2026-11-03 — 보안 점검 및 확인된 경계 수정

전체 결과·재현·한계: [보안 보고서](../security/2026-11-03-review.md).
기존 인증/소유권/공개 DTO/PNG 검증/원자적 크레딧/배포 CSP를 확인했다.
개발 서버에서 `.context`와 `docs/internal`의 합성 파일이 일반 URL과 `/@fs`로 200 노출되는
문제를 재현했다. 실제 DB·키·개인 데이터를 읽지 않았다. 비공개 경로·환경 파일·키·루트 밖
접근을 차단하고 Git의 `.env.*` 제외를 보완했다. 공개 에셋/앱 모듈은 정상 제공한다.

Node 경계에 소켓 IP 기반 읽기 포함 120회/분·쓰기 30회/분·클라이언트 동시 8/전체 처리 32,
전체 연결 128/헤더 64개·16KiB/본문 수신 30초·헤더 수신 10초, 큰 선언 본문 사전 413을 추가했다.
한도 초과는 429/Retry-After이며 위조 X-Forwarded-For를 신뢰하지 않는다. Origin은 정확한 허용
목록을 요구한다. `API_ALLOWED_ORIGINS`로 개발 포트를 명시할 수 있다. 이 보호는 로컬 단일
프로세스에 한정되며 운영 프록시·공유 제한·사용량/비용 정책은 별도 과제다.

AI 시스템 역할에는 코드 소유 플랫폼 지시만 남겼다. 작품 설정·페르소나·메모는 JSON user
참조 데이터로 분리했다. 비공개 긴 문자열의 부분 복사/Unicode 우회 검사를 보완하고, 차단 시
공개 delta/assistant 저장 없이 크레딧이 반환되는 것을 검증했다. 의역/인코딩 추출과 실제
모델의 안전성까지 보장하지 않는다. JSON/오류/SSE/Node 응답 보안 헤더와 no-store를 보완했다.
Vite/preview 프레이밍 차단 및 배포 설정 no-referrer도 적용했다. 배포는 실행하지 않았다.

의존성은 기존 그래프를 유지하며 6개 패키지의 호환 범위 보안 패치만 선별했다.
Vite 6.4.5, JOSE 6.2.15, Hono 4.13.16, follow-redirects 1.16.2, fast-copy 3.1.0,
Zod 4 계열 4.6.7. 최종 audit는 **34→30개(높음 23/중간 7/치명적 0)**,
운영 의존성 검사도 30개로 실패 상태다. URI decoder/Zod 3/UUID의 SDK 하위 경고가 남으며
호환성 없는 메이저 강제 교체나 기존 지갑 기능 삭제로 해결 완료로 표현하지 않았다.
현재 추적 텍스트(2MB 이하) 고신뢰 비밀 패턴 로컬 검사 0건. Git 전체 이력과 키 유효성 검사는 미실행이다.

검증: Node 24.14.0, 깨끗한 `npm ci --ignore-scripts` exit 0. `npm test` **245 passed /
0 failed / 0 skipped**(49.0초). `npm run build` **exit 0**(5.7초), `git diff --check` 통과.
기존 SDK annotation/큰 chunk 경고가 있으며 최대 앱 chunk는 약 2.50MB다. 보안 헤더의 HTTP
동작은 로컬 서버로 검사했고 별도 화면 스타일 변경은 없다. 실제 Privy 등록·OAuth/메일·운영
DB/LLM·침투 테스트·비용·백업·모니터링은 미검증/미확정이다. Privy 등록 보류를 유지했다.

## 2026-11-10 Astryx 도입 기반과 레퍼런스 조사

기준 `starlash7/fix-logged-in-pages` f4760dc. 사용자 승인에 따라 React 19.3.1과
`@astryxdesign/core` 0.7.11을 도입했다. design.md 팔레트를 옮긴 Iruka 테마, 전환 경계
`IrukaTheme`, 404 화면 전환까지가 범위다. 나머지 화면과 Astryx 전역 reset은 전환하지 않았다.
순서와 한계는 `plans/astryx-migration.md`, 결정과 미해결 입력은
`decisions/2026-11-10-astryx-reference-llm.md`에 있다.

React 19 영향은 인자 없는 `useRef` 두 곳의 타입과, 정적 렌더링이 이미지 preload `<link>`를
함께 내보내 링크 수를 세던 탐색 테스트 한 건이었다. 테스트는 `<a>`만 세도록 고쳤다.

검증: Node 24.14.0. 변경 전 `npm test` 245 passed. 변경 후 `npm test` **248 passed / 0 failed /
0 skipped**(106.2초), `npm run build` **exit 0**(11.3초), `git diff --check` 통과. 앱 chunk는
JS 약 2.77MB, CSS 387KB(gzip 65KB)다. 404 화면을 390/768/1440px에서 확인했다. 홈·마이페이지·
로그인·스튜디오는 변경 전 소스와 같은 의존성으로 나란히 띄워 3개 폭을 픽셀 비교했고 12건 모두
차이 0이었다. 이 비교는 API 없이 비로그인 상태만 다뤘다. 로그인 후 화면, 대화, 실제 Privy는
이번에 다시 확인하지 않았다.

Crack·BabeChat·EdenChat의 공개 첫 화면을 Craft Anything clean-room 모드로 기록하고 EdenChat·
BabeChat 공개 도움말을 Iruka 서버와 대조했다. BubbleChat은 웹 주소를 찾지 못했다. 기록은
`docs/archive/reference/2026-11-10-character-chat-reference.md`다. 서버 코드는 바꾸지 않았다.
실제 모델 연결은 제공자·키·안전 정책·크레딧 정책 입력이 필요하며 유료 호출은 하지 않았다.

## 2026-11-11 로그인 Astryx 전환과 대화별 모델 선택

사용자 결정: 화면 전환 순서(로그인부터), EdenChat처럼 대화마다 모델을 고르게 할 것.

로그인 카드(로그인 페이지, 비로그인 마이페이지)와 이메일 인증 단계를 Astryx 컴포넌트로 바꿨다.
문구와 Privy 흐름은 같다. `login.css`는 쓰지 않게 된 규칙을 지워 그림 영역·배치만 남겼다.
Astryx `reset.css`는 Vite 변환으로 테마 경계 안에만 적용한다. 테마 info 색은 핑크/액션 잉크다.

서버에 모델 카탈로그를 추가했다. 턴마다 고른 모델 id의 어댑터로 생성하고, 재생성 때 다른 모델을
고를 수 있다. 목록에 없는 id는 다른 모델로 대체하지 않고 거절한다. `/api/models`는 표시 이름을 낸다.
로컬 실모델 구성은 여러 모델을 받을 수 있다(LOCAL_SETUP). 시작 창에서 고른 모델을 서버가 저장하지
않아 대화 화면이 첫 모델로 돌아가던 결함은 대화별 선택을 이 기기에 기억해 고쳤다.

검증과 미검증은 PR 본문과 아래 수치를 따른다. 이메일 인증 단계 화면, 실제 Privy 로그인, 여러 실제
모델 호출은 확인하지 않았다. 다른 제공자 어댑터는 없다.

## 2026-11-11 운영 방향, 홈 캐러셀, 문체 프리셋

사용자 결정: "끝이 있는 이야기 + 공식 작품관(Iruka ONLY)". CURRENT_SCOPE·AGENTS·decisions에 기록했다.
공개 작품에 엔딩 개수(`endingCount`)만 내고, `Iruka ONLY`는 지정된 공식 계정(시드 가져오기)만 붙인다.
홈은 Iruka ONLY → 결말이 있는 이야기 → 이번 주 대화가 많았던 이야기 → 새로 공개된 이야기 → 태그 줄의
Astryx 캐러셀이며 작품 없는 줄은 숨긴다. 모델마다 플랫폼 문체 프리셋을 붙일 수 있고
`npm run style:compare`로 원본 작품 장면의 비교 보고서를 만든다(기본은 테스트 응답).

검증: `npm test` 266 passed / 0 failed, `npm run build` exit 0, `git diff --check` 통과.
시드 작품 2개를 로컬 DB에 넣고 홈을 390/768/1440px에서 확인했으며 가로 스크롤은 없었다.
실제 문체 평가(유료 호출), Iruka ONLY 작품 제작, 마스트헤드 문구 변경은 하지 않았다.

## 2026-11-11 보완

마스트헤드 문구와 추천 순서, 끊겨 있던 "이야기 둘러보기" 링크(`#home-works`), 검색의 결말 필터와
홈 결말 줄의 전체 보기, 작품 상세 엔딩 개수, 원본 작품 2개의 Iruka ONLY 지정을 반영했다. 공식 작품 소유자는
일반 스튜디오에서 계속 수정할 수 있다. 원본 작품의 `**이름** 『대사』` 표기가 작품 상세·시작 창·대화에서
`**`로 그대로 보이던 결함을 대사·지문 해석 함수 하나로 합쳐 고쳤다(검색도 같은 규칙).
로컬 DB는 시드 원고 변경 때문에 백업 후 새로 만들었다. 홈·결말 검색·작품 상세·Iruka ONLY를 390/768/1440px에서 확인했다.
