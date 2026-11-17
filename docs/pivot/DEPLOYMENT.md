# 운영 서버 실행

`npm start`(server/main.ts)는 API와 빌드된 화면(`dist`)을 Node 프로세스 하나로 서빙한다.
SSE 응답과 백그라운드 작업 때문에 상시 실행되는 Node 호스트(컨테이너·VM)를 전제로 한다.
Vercel 정적 배포는 `/api`를 실행하지 않는다. 운영에서는 Railway(`iruka-api` 프로젝트의 `api` 서비스, Postgres·`/data` 볼륨 포함)가 API를 실행하고, `vercel.json`이 `/api/*`를 그 주소로 넘긴다. 두 서비스 모두 `main` 푸시로 자동 배포된다. Vercel→Railway 두 단계 프록시라 `TRUSTED_PROXY_HOPS=2`.

## 순서

1. `npm ci && npm run build`
2. `DATABASE_URL=… npm run db:migrate` — 배포마다 서버 시작 전에 한 번 실행한다(기존 데이터는 지우지 않는다).
3. 아래 환경변수로 `npm start`

## 공식 작품 넣기

`seed/works`의 공식 작품은 `SEED_DATABASE_URL=… node --experimental-strip-types scripts/seed/seed-production.ts --production`으로 넣는다(`DATABASE_URL`은 비워 둔다). 다시 실행해도 중복으로 만들지 않는다. Railway Postgres는 내부망 전용이라 실행하는 동안만 TCP 프록시를 열고 끝나면 지운다.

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
| `TRUSTED_PROXY_HOPS` | 아니오 | 기본 0(소켓 주소로 속도 제한). 로드밸런서 뒤면 앞단 프록시 수(보통 1)로 설정해 `X-Forwarded-For`의 클라이언트 주소로 제한 |

`LOCAL_TEST_CHAT`, `LOCAL_LIVE_MODEL`이 켜져 있으면 시작을 거부한다. 빠진 설정은 이름만 출력하고 값은 출력하지 않는다.

## 현재 한계

- 운영 모델 조립 경로가 아직 없다. 모델 목록은 사용 불가로 표시되고 대화 요청은 503이다.
- 이미지는 볼륨 디렉터리라 서버를 여러 대로 늘리려면 공유 객체 저장소가 필요하다.
- 요청 속도 제한은 프로세스별이다. 프록시 뒤에서 `TRUSTED_PROXY_HOPS`를 안 쓰면 모든 사용자가 한 주소로 묶인다.
- 화면 보안 헤더는 `vercel.json`의 `/(.*)` 항목을 그대로 읽는다. 바꿀 때는 그 파일만 고친다.
