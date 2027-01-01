# 운영 서버 실행

`npm start`(server/main.ts)는 API와 빌드된 화면(`dist`)을 Node 프로세스 하나로 서빙한다.
SSE 응답과 백그라운드 작업 때문에 상시 실행되는 Node 호스트(컨테이너·VM)를 전제로 한다.
Vercel 정적 배포는 `/api`를 실행하지 않는다. 운영에서는 Railway(`iruka-api` 프로젝트의 `api` 서비스, Postgres·`/data` 볼륨 포함)가 API를 실행하고, Vercel 함수 `api/site.ts`가 `/api/*`를 `API_ORIGIN`(Railway 주소)로 넘기면서 `API_PROXY_SECRET` 헤더와 호출자 IP를 붙이고, API는 이 헤더가 없는 요청을 거절한다(`/healthz`만 예외). 그래서 Railway 주소로 직접 호출해 요청 제한을 우회할 수 없다. 이 함수는 `vercel.json`의 `regions`로 API와 같은 샌프란시스코(`sfo1`)에서 돌린다. 예전에는 미들웨어였는데, 운영의 미들웨어는 지역 설정과 상관없이 독자 가까이에서 돌아 한국에서 누른 요청이 파리를 거쳐 호출마다 0.95초가 걸렸다(2027-01-01 측정. 미리보기 배포의 미들웨어는 지역 설정을 따라 빠르게 보이므로 운영 주소에서 잰다). API를 다른 지역으로 옮기면 함께 바꾼다. 함수는 독자가 연결을 끊은 것을 API에 알리지 않는다. 그래서 연결이 끊겨도 쓰던 답변은 남고, 답변 중단은 `DELETE /api/chats/:id/turns/:turnId`로 따로 요청한다. 두 서비스 모두 `main` 푸시로 자동 배포된다. Vercel은 GitHub 검사 `node`가 통과해야 운영 주소에 반영하고(2026-12-21 설정, `node`는 테스트와 화면 검사가 모두 통과해야 통과한다), Railway는 아직 검사를 기다리지 않는다.

## 순서

1. `npm ci && npm run build`
2. `DATABASE_URL=… npm run db:migrate` — 배포마다 서버 시작 전에 한 번 실행한다(기존 데이터는 지우지 않는다).
3. 아래 환경변수로 `npm start`. Railway의 시작 명령은 `node --experimental-strip-types server/main.ts`다. `npm start`로 띄우면 배포로 서버를 바꿀 때 npm이 오류로 끝나, GitHub의 지난 커밋에 배포 실패가 찍힌다.

## 공식 작품 넣기

실제 원고는 비공개 저장소 `starlash7/iruka-stories`에 있고, 공개 저장소의 `seed/works`에는 독자에게 보이는 정보와 대역 비공개 설정만 있다. 프롬프트와 결말 조건이 공개되면 작품이 망가지기 때문이다. 아래 두 명령은 `IRUKA_STORIES=<비공개 저장소를 받은 폴더>`가 없으면 시작하지 않는다. 원고를 고치면 비공개 저장소에 커밋한 뒤 `IRUKA_STORIES=… node --experimental-strip-types scripts/seed/make-stand-ins.ts`로 대역을 다시 만든다.

공식 작품은 `IRUKA_STORIES=… SEED_DATABASE_URL=… node --experimental-strip-types scripts/seed/seed-production.ts --production`으로 넣는다(`DATABASE_URL`은 비워 둔다). 먼저 그대로 돌려 결과만 보고(모두 되돌린다), 괜찮으면 `--apply`를 붙인다. 운영에 없는 작품만 만들고 그림을 연결하며, 이미 있는 작품은 건드리지 않는다. 운영의 두 공식 작품은 2026-11-17에 운영자 계정으로 소유자를 옮겼다. 이미 넣은 작품의 원고를 고쳤다면 `IRUKA_STORIES=… SEED_DATABASE_URL=… node --experimental-strip-types scripts/seed/update-works.ts --production <운영에 있는 원고의 비공개 저장소 커밋> <작품 폴더 이름>…`으로 새 버전을 낸다. 먼저 그대로 돌려 결과만 보고(모두 되돌린다), 괜찮으면 `--apply`를 붙인다. 스튜디오에서 고친 작품은 덮어쓰지 않고, 진행 중인 대화는 시작한 버전을 유지한다. Railway Postgres는 내부망 전용이라 실행하는 동안만 TCP 프록시를 열고 끝나면 지운다.

## 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `DATABASE_URL` | 예 | 운영 PostgreSQL |
| `PRIVY_APP_ID`, `PRIVY_VERIFICATION_KEY` | 예 | 브라우저 빌드의 `VITE_PRIVY_APP_ID`와 같은 앱. 검증 공개키(ES256) |
| `APP_ORIGINS` | 예 | 사이트 주소(정확한 https origin, 쉼표 구분, `*` 불가). localhost만 http 허용 |
| `IMAGE_DIRECTORY` | 예 | 업로드 이미지의 영구 볼륨 경로. 서버 한 대 전용이며 볼륨 백업이 필요하다 |
| `PORT`, `HOST` | 아니오 | 기본 8080, 0.0.0.0 |
| `STATIC_DIRECTORY` | 아니오 | 기본 `dist` |
| `RUN_MAINTENANCE` | 아니오 | 기본 1. 만료 턴 복구를 이 프로세스에서 15초마다 실행. 서버가 여러 대면 한 대만 1 |
| `OPENAI_API_KEY` | 아니오 | 대화 안전 검사(OpenAI moderation)와 GPT 모델. 없으면 대화 기능 전체가 꺼진다(503) |
| `ANTHROPIC_API_KEY` | 아니오 | Claude Haiku/Sonnet/Opus 5.5 |
| `GEMINI_API_KEY`, `GEMINI_FLASH_MODEL`, `GEMINI_PRO_MODEL` | 아니오 | Gemini. 모델 id(`gemini-…`)를 넣은 항목만 열린다 |
| `DAILY_FREE_CREDITS` | 아니오 | 기본 30. 로그인 사용자에게 한국 시간 하루 1회 지급. 0이면 지급 안 함. 비용 상한으로 하루 200계정, 한 주소에서 20계정까지만 지급(`server/production/modelCatalog.ts`) |
| `GUEST_DAILY_TRIALS` | 아니오 | 기본 0(꺼짐). 로그인 없는 체험을 한국 시간 하루에 몇 개까지 새로 열지 정한다. `API_PROXY_SECRET`이 있어야 켜진다([결정](decisions/2026-12-22-guest-trial.md)) |
| `BNB_LEDGER_ADDRESS` | BNB 연동 시 | BNB 테스트넷에 배포한 `IrukaLedger` 주소. 없으면 충전·기록·정산이 꺼진다. 예전 `IRUKA_LEDGER_ADDRESS`는 읽지 않는다 |
| `CHAIN_KEEPER_KEY` | BNB 연동 시 | 체크포인트를 기록하고 정산 받을 지갑에 서명하는 키퍼 키. 테스트 BNB가 조금 필요하다. 없으면 충전 확인만 된다 |
| `BNB_RPC_URL` | 선택 | 기본 공개 RPC. 화면은 `VITE_BNB_RPC_URL`을 따로 쓰고, 바꾸면 `vercel.json`의 `connect-src`도 바꾼다 |
| `CHECKPOINT_INTERVAL_MS`·`CREATOR_SHARE_BPS` | 선택 | 기본 1시간·50%. 비율은 배포한 컨트랙트의 `creatorBps`와 같아야 한다 |
| `API_PROXY_SECRET` | 운영 권장 | 32자 이상. Vercel의 같은 이름 값과 일치해야 한다. 설정하면 요청 제한은 Vercel 함수가 알려 준 호출자 IP 기준 |
| `TRUSTED_PROXY_HOPS` | 아니오 | 기본 0(소켓 주소로 속도 제한). 로드밸런서 뒤면 앞단 프록시 수(보통 1)로 설정해 `X-Forwarded-For`의 클라이언트 주소로 제한 |

`LOCAL_TEST_CHAT`, `LOCAL_LIVE_MODEL`이 켜져 있으면 시작을 거부한다. 빠진 설정은 이름만 출력하고 값은 출력하지 않는다.

## 현재 한계

- 모델 목록·턴당 크레딧은 `server/production/modelCatalog.ts`에 있다(가벼운 모델 3, 중간 10~12, 최상위 25 크레딧).
- 이미지는 볼륨 디렉터리라 서버를 여러 대로 늘리려면 공유 객체 저장소가 필요하다.
- 요청 속도 제한은 프로세스별이다. 프록시 뒤에서 `TRUSTED_PROXY_HOPS`를 안 쓰면 모든 사용자가 한 주소로 묶인다.
- 화면 보안 헤더는 `vercel.json`의 `/(.*)` 항목을 그대로 읽는다. 바꿀 때는 그 파일만 고친다.
- 작품 주소(`/works/:id`)의 공유 미리보기와 `/sitemap.xml`은 `api/site.ts`가 API의 공개 데이터로 만든다. API가 멈추면 작품 화면은 기본 미리보기로 열리고 사이트맵은 503을 낸다. Railway 주소로 직접 연 화면에는 적용되지 않는다.
