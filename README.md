# Iruka

끝이 있는 이야기와 공식 작품관(Iruka ONLY)을 내세우는 한국어 스토리 채팅 서비스입니다. [playiruka.space](https://playiruka.space)

화면은 React/Vite(Vercel), API는 Node와 PostgreSQL(Railway)입니다. 로그인은 Privy Google을 쓰고, 펄 장부는 GIWA 테스트넷에 기록합니다.

## 로컬 실행

```sh
nvm use
npm ci
cp .env.example .env.local
npm run db:migrate
npm run dev
```

`.env.local`에 `VITE_PRIVY_APP_ID`, `PRIVY_APP_ID`, `PRIVY_VERIFICATION_KEY`를 넣고 Privy 대시보드에서 Google과 로컬 origin을 켜세요.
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
