# Iruka Feature Map

현재 범위: [CURRENT_SCOPE](CURRENT_SCOPE.md). 한국어 AI 캐릭터·스토리
플랫폼이다.

| 파일 | 역할 |
|---|---|
| src/main.tsx | 앱 lazy 로드 |
| src/app-main.tsx, privyConfig.ts | Google·지갑 인증 provider, 자동 지갑 생성 off |
| src/features/auth/** | Google·지갑 공통 로그인, 안전한 작품 복귀 |
| src/AuthActions.tsx, PrivyAuthActions.tsx, AccountView.tsx | 지갑에 의존하지 않는 로그인·계정 상태 |
| src/App.tsx, src/routes | 공통 셸과 기능별 라우트(찜 보관함 포함) |
| src/features | 채팅, 스튜디오, 탐색/사용자, 크레딧 화면 |
| src/features/user/profile, server/core/profile.ts | 마이페이지 프로필 편집, 서버 저장, 헤더 동기화. 본인 전용 API |
| server/product | 실제 서비스/마이그레이션 통합, 명시적 로컬 테스트 모델·크레딧 정책 |
| server/chat/index.ts, server/chat/engine | 대화 한 번의 처리와 이야기 엔진: understand(파악), direct(연출), write(모델 호출), check(검사). 모델에 보내는 지시는 replyDirection.ts와 sceneBrief.ts |
| server/chat/reader.ts | 소유권 확인된 대화 목록·화면 데이터, 진행 중 요청 상태 |
| server/chat/library.ts, server/library | 대화 이름·폴더 관리, 본인 찜 API와 소유권 검증 |
| src/features/chat/ChatLibrary.tsx, LibraryDialog.tsx | 보관함 폴더·대화 관리, 추가 로딩과 오류 복구 |
| src/features/chat/MessageSearch.tsx, ReadingSettings.tsx | 선택 분기 문자 검색, 기기별 읽기 설정 |
| src/features/discover/usePages.ts, WorkPages.tsx, FavoritesPage.tsx | 탐색 추가 로딩, 중복·이전 요청 차단, 비공개 찜 목록 |
| src/features/discover/ReaderSession.tsx, WorkConversationActions.tsx | 인증 준비·계정 격리, 같은 작품의 최근 대화 이어하기 |
| src/features/discover/WorkPresentation.tsx, src/features/media | 공개 소개·갤러리·도입 이미지, 확대 보기, 숨긴 탭 이미지 지연 조회 |
| src/features/studio/BatchImages.tsx, AssetFields.tsx, GalleryFields.tsx | 이미지 일괄 등록·검색·연결, 공개 갤러리 편집과 동일 화면 미리보기 |
| src/features/chat/StatusPanel.tsx | 구조화된 상태 표시, 자유 텍스트 보존 |
| seed/approved-*-assets.json, public/stories, seed/media | 출처·해시가 고정된 채택 원본, 공개/비공개 이미지 구분 |
| scripts/seed/attach-artwork.ts | 기존 원고·고정 대화를 보존하는 명시적 로컬 에셋 연결 |
| scripts/seed/stories.ts, standIn.ts, make-stand-ins.ts | 비공개 원고의 위치(`IRUKA_STORIES`), 공개 저장소에 두는 대역 원고 만들기 |
| scripts/seed/update-works.ts, updateWorks.ts | 고친 시드 원고를 새 버전으로 발행, 기본은 되돌리는 시험 실행, 스튜디오 수정본 보호 |
| server/media, server/studio/migrations/0201_asset_versions.sql | 이름 있는 이미지 코드 업로드, 불변 이미지 버전과 공개·대화 접근 경계 |
| src/features/discover/CollectionHeading.tsx, src/ui/StateArtwork.tsx, public/illustrations | 공통 화면 제목·상태 그래픽과 원본 홈 일러스트; 출처는 docs/assets/ui-illustrations.md |
| src/ui, src/styles.css, public/fonts | 공통 컴포넌트·토큰과 자체 호스팅 Pretendard |
| src/themes/iruka, src/astryx-themes.ts, src/ui/IrukaTheme.tsx | Astryx Iruka 테마(생성 산출물 포함)와 전환 화면 경계. 전환 순서는 docs/archive/plans/astryx-migration.md |
| src/ui/NotFoundState.tsx | Astryx로 전환한 404 화면 |
| server/models/catalog.ts, server/product/modelRuntime.ts | 대화별 모델 선택: 모델 id별 어댑터·정책·표시 이름, 목록 밖 id 거절, 요약 모델 지정 |
| src/features/discover/HomeShelves.tsx, ShelfCard.tsx, buildHomeShelves.ts | 홈 캐러셀: Iruka ONLY·이번 주 대화(3작품부터)·신작·태그 줄, 작품 없는 줄 숨김 |
| server/studio (officialUserIds), src/shared/contracts.ts (officialTag) | Iruka ONLY 태그는 지정된 공식 계정만 사용 |
| src/features/studio/writingTips.ts, src/shared/lorebook.ts | 발행을 막지 않는 설정 점검. 설정집 선택은 서버와 같은 코드로 계산 |
| server/models/stylePresets.ts, styleComparison.ts, scripts/style/compare-styles.ts | 모델별 문체 프리셋과 원본 작품 장면의 모델·문체 비교 보고서(`npm run style:compare`) |
| src/features/media/storyLine.ts, discover/searchHref.ts | 대사(`@이름@`, `**이름**`)·지문 표기 해석 하나를 작품 상세·대화·검색이 공유 / 검색 주소(검색어·태그·유형·결말 필터) |
| src/features/chat/EndingCard.tsx, endingImage.ts | 도착한 결말 카드 / 결말 글 없이 제목·작품 그림·모은 엔딩 수만 담은 공유 그림과 기기별 공유 |
| src/features/chat/EpisodeProgress.tsx, messageTree.ts | 회차 진행·갈림길 카드(읽은 길 표시), 결말 뒤 갈림길로 돌아가기, 응답 넘기기로 옛 길의 끝까지 복귀 |
| src/features/studio/StudioInsights.tsx | 작품별 독자 통계, 멈춘 회차와 그 회차의 진행 방향으로 가는 버튼 |
| src/features/wallet/LedgerPage.tsx, GET /api/ledger | 로그인 없이 보는 공개 장부. 브라우저가 체인에서 직접 읽어 대조 |
| server/main.ts, server/production/**, server/startServer.ts | 운영 서버: 환경변수 설정, API+화면 한 프로세스, vercel.json 화면 헤더 재사용, 유지보수 주기(DEPLOYMENT.md) |
| server/core/accountErasure.ts, migrations/0007_account_erasure.sql, src/features/user/AccountWithdrawal.tsx | 회원 탈퇴: 개인 기록 삭제·비우기, 원장 익명 보존, 발행 작품 비공개 |
| server/chat/storyMemory.ts, memory.ts, summarize.ts, src/features/chat/MemoryPanel.tsx | 이야기 기억: 여섯 번마다 정리, 갈래별 보관, 장면에 맞게 고르기, 독자의 수정·삭제(docs/ARCHITECTURE.ko.md) |
| src/features/chat/aiDisclosure.ts | AI 생성 고지(모델 응답 표시, 작가 시작 장면 제외) |
| src/features/chat/chatModel.ts | 사용 가능한 모델 선택과 대화별 모델 기억(이 기기) |
| src/shared | DTO, API 클라이언트, SSE parser |
| server/db, migrations | PostgreSQL 스키마, 파일 로컬 DB와 독립 테스트 DB |
| server/core | Privy 검증, 계정/소유권, 작품 공개 경계, 버전 고정, 턴 멱등성, SSE/서비스 계약 |
| server/security/**, server/chat/privateOutput.ts | 로컬 HTTP 속도/동시 처리/Origin·보안 헤더, 비공개 긴 출력 조각 검사 |
| server/app.ts, nodeServer.ts, dev.ts | 주입형 HTTP 라우터, Node 스트림 브리지, 로컬 구성 |
| scripts/setup-local.mjs, check-environment.ts | 로컬 환경 초기화·비밀값을 출력하지 않는 설정 진단 |
| server/product/modelRuntime.ts | 명시적 로컬 서버 정책으로만 실제 모델 어댑터 조합; 기본 비활성화 |
| scripts/dev.mjs, migrate.ts | Vite/API 함께 실행, 실제 DB 마이그레이션 |
| tests/core-* | DB/인증/권한/API/SSE/UI/멱등성 검증 |
| public/brand | 로고와 공유 그림 |
| src/bnbChain.ts | BNB Smart Chain 테스트넷 정의. 충전, 기록 확인, 정산 수령이 쓴다 |

파일 소유권·공개 함수·route export를 처음 정한 기록은 [공통 인계](archive/pivot/FOUNDATION_HANDOFF.md), [API](archive/pivot/API_CONTRACT.md),
[UI](archive/pivot/UI_FOUNDATION.md)에 있다. 지금 기준은 코드다.

검증: `npm ci`, `npm run db:migrate`, `npm test`, `npm run build`.
로컬 실행: `npm run dev`. 실제 OAuth/OTP·운영 DB·유료 모델·체인 배포는 별도 검증 대상이다.
