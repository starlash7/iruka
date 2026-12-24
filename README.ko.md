<p align="center">
  <a href="https://playiruka.space"><img src="docs/assets/readme-screens-ko.webp" alt="이루카. 내 선택으로 결말까지 가는 이야기"></a>
</p>

<h1 align="center">Iruka 이루카</h1>

<p align="center">
  <a href="README.md">English</a> · <b>한국어</b>
</p>

<p align="center">
  선택에 따라 결말이 달라지는 한국어 스토리 채팅 플랫폼
</p>

<p align="center">
  <a href="https://playiruka.space"><b>웹사이트</b></a> ·
  <a href="#이야기-구조">이야기 구조</a> ·
  <a href="#기능">기능</a> ·
  <a href="#기술-스택">기술 스택</a> ·
  <a href="#시작하기">시작하기</a> ·
  <a href="#문서">문서</a>
</p>

<br>

이루카에서 독자는 AI 캐릭터와 대화하며 이야기의 주인공이 됩니다. 대화는 자유롭지만 이야기에는 회차와 갈림길이 있고, 독자는 작가가 쓴 여러 결말 중 하나에 도착합니다. 누구나 스튜디오에서 작품을 만들어 발행할 수 있습니다.

## 이야기 구조

<img src="docs/assets/readme-story-ko.webp" alt="작품 「막차는 던전행」의 구조. 1화와 2화를 지나 갈림길에서 3화나 4화로 나뉘고, 네 엔딩 중 하나에 닿는다">

작가는 회차의 목표, 갈림길, 결말의 규칙을 씁니다. 회차 안에서 무슨 말을 할지는 독자가 정합니다. 결말을 본 독자는 갈림길로 돌아가 다른 길을 고를 수 있고, 아직 보지 못한 결말은 개수만 보입니다.

## 기능

### 읽기

- 회차가 있는 이야기와 자유롭게 이어지는 캐릭터 대화
- 갈림길로 돌아가기, 작품별 엔딩 모음, 엔딩 공유 이미지
- 답변 다시 받기, 메시지 수정, 원하는 장면에서 새 갈래 열기
- 직접 보고, 고치고, 지울 수 있는 이야기 기억
- 장면에 맞는 추천 답변, 장소와 관계를 보여 주는 상태창
- 페르소나, 대화 보관함과 폴더, 글자 크기와 줄 간격 설정
- 한국어와 영어 화면

### 만들기

<img src="docs/assets/readme-studio-ko.webp" alt="스튜디오의 회차 편집 화면과 독자 통계. 회차별 완료율, 독자가 멈춘 곳, 갈림길 선택 비율을 보여 준다">

- 등장인물, 시작 상황, 회차, 갈림길, 결말을 다루는 작품 편집기
- 키워드로 불러오는 설정집, 이미지 일괄 등록, 공개 화면 미리보기
- 발행 전 설정 점검, 독자가 멈춘 회차를 찾아 바로 고치는 통계

<sub>통계는 예시 데이터입니다.</sub>

## 작동 방식

<img src="docs/assets/readme-engine-ko.webp" alt="답변 하나가 만들어지는 과정. 입력 검사, 이야기 위치 계산, 장면 지시, 답변 생성, 비공개 보호, 결말 판정의 여섯 단계를 거친다">

AI는 장면을 쓰고, 이야기의 진행은 서버가 맡습니다. 지나온 회차, 고른 길, 쌓인 수치를 서버가 세고 작가가 정한 규칙으로 결말을 판정하므로, 모델을 바꿔도 이야기의 구조가 유지됩니다.

### 기억

<img src="docs/assets/readme-memory-ko.webp" alt="이야기가 기억하는 것. 최근 장면, 서버의 이야기 기록, 장기 기억, 독자의 메모를 두고 장면마다 필요한 기억을 고른다">

여섯 번 주고받을 때마다 관계, 약속, 알게 된 것, 사건을 짧은 기억으로 남기고, 답변마다 그 장면에 필요한 것을 골라 씁니다. 기억은 길마다 따로 있어서 갈림길로 돌아가면 다른 길의 기억은 빠집니다. 독자는 기억을 열어 보고, 고치고, 지울 수 있습니다.

요청 처리, 장면 지시, 기억, 모델, 알려진 한계는 [아키텍처 문서](docs/ARCHITECTURE.ko.md)에 있습니다.

## 기술 스택

| 영역 | 사용 기술 |
|---|---|
| 화면 | React 19, TypeScript, Vite |
| 서버 | Node.js 24, PostgreSQL, Server-Sent Events |
| AI | Claude (Gemini, GPT 연결 지원) |
| 로그인 | Privy |
| 배포 | Vercel, Railway |

## 시작하기

Node.js 24.14 이상이 필요합니다. 로컬 데이터베이스는 파일로 만들어지므로 따로 설치하지 않습니다.

```sh
git clone https://github.com/starlash7/iruka.git
cd iruka
npm ci
npm run setup:local   # .env.local 생성
npm run db:migrate
npm run dev
```

로그인과 AI 응답에는 키가 필요합니다. [로컬 설정](docs/pivot/LOCAL_SETUP.md)을 참고하세요.

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 화면과 API를 함께 실행 |
| `npm run eval` | 이야기 진행, 공개 범위, 펄 사용 등 핵심 동작 검사 |
| `npm test` | 전체 테스트 |
| `npm run build` | 타입 검사와 배포용 빌드 |

### 폴더 구조

```
src/         화면
server/      API, 대화 처리, 모델 연결
seed/        공식 작품 원고
migrations/  데이터베이스 스키마
eval/        핵심 동작 검사
tests/       테스트
docs/        문서
```

## 문서

- [현재 범위](docs/pivot/CURRENT_SCOPE.md): 제품 방향과 운영 중인 기능
- [기능 지도](docs/FEATURE_MAP.md): 기능별 코드 위치
- [디자인](design.md): 색, 글자, 화면 규칙
- [운영과 배포](docs/pivot/DEPLOYMENT.md): 환경변수와 배포 순서
- [작업 규칙](AGENTS.md): 기여할 때 지킬 것

## 라이선스

[MIT](LICENSE)
