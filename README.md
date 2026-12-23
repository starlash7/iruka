# Iruka

끝이 있는 이야기와 공식 작품관(Iruka ONLY)을 내세우는 한국어 스토리 채팅 서비스입니다. [playiruka.space](https://playiruka.space)

화면은 React/Vite(Vercel), API는 Node와 PostgreSQL(Railway)입니다. 로그인은 Privy로 구글과 지갑을 쓰고, 펄 충전·장부 기록·작가 정산은 BNB Smart Chain 테스트넷에서 합니다.

## 로컬 실행

```sh
nvm use
npm ci
cp .env.example .env.local
npm run db:migrate
npm run dev
```

`.env.local`에 `VITE_PRIVY_APP_ID`, `PRIVY_APP_ID`, `PRIVY_VERIFICATION_KEY`를 넣고 Privy 대시보드에서 Google, 지갑(External wallets)과 로컬 origin을 켜세요.
값이 없어도 앱은 실행되지만 로그인할 수 없습니다. 자세한 설정은 [로컬 설정](docs/pivot/LOCAL_SETUP.md)에 있습니다.

## 검사

```sh
npm run eval
npm test
npm run build
```

## 문서

- [작업 규칙](AGENTS.md)
- [현재 범위](docs/pivot/CURRENT_SCOPE.md)
- [디자인](design.md)
- [운영과 배포](docs/pivot/DEPLOYMENT.md)
- [Feature map](docs/FEATURE_MAP.md)

## 음성과 움직이는 표지

파일을 넣으면 켜지고, 없으면 화면에 아무것도 나오지 않는다. 아래 명령은 외부 호출이 없어 비용이 들지 않는다.

1. `npm run media:index`로 녹음할 대사 목록 `.context/recordings.csv`를 만든다.
2. 음성은 목록의 파일 이름 그대로 `public/voices/`에, 표지 영상은 `banner.jpg` 옆에 `banner.mp4`로 넣는다. 상업 이용이 허용된 합성 음성만 쓴다.
3. `npm run media:index`를 다시 실행하고 함께 커밋한다. 첫 장면의 모든 줄이 있어야 듣기 버튼이 나온다.
