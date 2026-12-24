<p align="center">
  <a href="https://playiruka.space"><img src="docs/assets/readme-screens.webp" alt="이루카. 내 선택으로 결말까지 가는 이야기"></a>
</p>

<h1 align="center">Iruka 이루카</h1>

<p align="center">
  선택에 따라 결말이 달라지는 한국어 스토리 채팅 플랫폼
</p>

<p align="center">
  <a href="https://playiruka.space"><b>웹사이트</b></a> ·
  <a href="#기능">기능</a> ·
  <a href="#기술-스택">기술 스택</a> ·
  <a href="#시작하기">시작하기</a> ·
  <a href="#문서">문서</a>
</p>

<br>

이루카에서 독자는 AI 캐릭터와 대화하며 이야기의 주인공이 됩니다. 작품은 회차로 나뉘고, 갈림길에서 고른 길과 쌓인 상태에 따라 작가가 쓴 여러 결말 중 하나에 도착합니다. 누구나 스튜디오에서 작품을 만들어 발행할 수 있습니다.

## 기능

**읽기**

- 회차, 갈림길, 여러 결말이 있는 작품과 자유롭게 이어지는 캐릭터 대화
- 결말을 본 뒤 갈림길로 돌아가기, 작품별 엔딩 모음, 엔딩 공유 이미지
- 답변 다시 받기, 메시지 수정, 원하는 장면에서 새 갈래 열기
- 장면에 맞는 추천 답변, 장소와 관계를 보여 주는 상태창
- 페르소나, 대화 보관함과 폴더, 글자 크기와 줄 간격 설정

**만들기**

- 등장인물, 시작 상황, 회차, 갈림길, 결말을 다루는 작품 편집기
- 키워드로 불러오는 설정집, 이미지 일괄 등록, 공개 화면 미리보기
- 발행 전 설정 점검, 회차별 완료율과 독자가 멈춘 지점 통계

## 기술 스택

| 영역 | 사용 기술 |
|---|---|
| 화면 | React 19, TypeScript, Vite |
| 서버 | Node.js 24, PostgreSQL, Server-Sent Events |
| AI | Claude, GPT, Gemini |
| 로그인 | Privy |
| 배포 | Vercel(화면), Railway(API) |

```mermaid
flowchart LR
  R[브라우저] --> V[Vercel<br>화면, API 중계]
  V --> A[Railway<br>Node API]
  A --> D[(PostgreSQL)]
  A --> M[AI 모델]
```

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
