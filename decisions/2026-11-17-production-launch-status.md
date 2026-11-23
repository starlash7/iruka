# 운영 배포 구성과 모델 라인업

사용자 요청(2026-11-17): 캐릭터챗 작업을 main에 모으고, 운영 API·자동 배포·모델 연동을 진행한다.

## 결정
- 피벗 브랜치 스택(PR #14~#21, `capy/claudemd-5`)과 채팅 보완(PR #22)을 main에 병합했다. 사용자 지시로 main push·배포를 했다.
- 화면은 Vercel, API는 Railway(`iruka-api`: `api` 서비스 + Postgres + 볼륨). `vercel.json`이 `/api/*`를 Railway로 넘긴다. 둘 다 main 푸시로 자동 배포된다(`git.deploymentEnabled`는 main만).
- 결제: Railway Hobby(월 $5) 구독, Vercel Pro는 기존 유지. Railway 볼륨 백업은 Pro 전용이라 미설정.
- 운영 DB에 공식 작품 2개(`seed/works`)를 `scripts/seed/seed-production.ts`로 넣었다. 소유자는 공식 계정이다.
- 모델: OpenAI·Claude·Gemini 어댑터. 라인업과 턴당 크레딧은 국내 캐릭터챗 시세(로판AI 방식, 1크레딧≈10원)를 따른다. 가벼운 모델 3, Sonnet 10, Gemini Pro 12, Opus 25. 로그인 사용자에게 한국 시간 하루 30크레딧(테스트 크레딧).
- 안전 검사는 OpenAI moderation이다. OpenAI 키가 없으면 대화 전체가 꺼진다. 지금은 키가 없어 6개 모델이 모두 "준비 중"으로 보인다.

## 운영에서 고친 결함
- 운영 Postgres에서 jsonb 값이 문자열로 이중 저장되던 문제(`server/db/index.ts`). PGlite 테스트로는 재현되지 않는다.

## 남은 입력
- OpenAI 키(필수, 약 $10 충전). Claude·Gemini 키와 Gemini 모델 id(`GEMINI_FLASH_MODEL`, `GEMINI_PRO_MODEL`)는 선택.
- 작품 소유자 이전: 사용자가 운영 사이트에 한 번 로그인해야 한다.
- 3번(작품 비공개·삭제, 발행 전 검사), 5번(체인 선택기·지갑 패널 노출 범위) 결정.
- 출시 전: Privy 운영 모드 전환(현재 150명 제한), DB 백업 방식. (탈퇴 후 24시간 내 재가입 무료 펄 차단은 2026-11-24 반영)
- `CLAUDE.md`·`AGENTS.md`의 "main push/merge, 배포 금지" 문구가 현재 작업 방식과 다르다. 수정 여부 미정.

## 2026-11-19 GIWA 제출 준비
- 로그인은 Google·지갑 2가지(Privy). 이메일 로그인 제거, 기존 이메일 계정은 유지. GIWA 제출용으로 지갑 기능은 보존한다.
- 카드 시절 미사용 코드·배너 이미지 삭제(`public` 57MB→41MB).
- CSP `connect-src`에 GIWA RPC 허용, 공유 메타·sitemap·한국어 푸터 추가.
- 남은 것: OpenAI 키, 작품 추가(이미지 필요), Privy 대시보드 Email 끄기·운영 모드, 404 응답 코드, GIWA 온체인 요건 확인.
