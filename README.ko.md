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
  <a href="https://github.com/starlash7/iruka/actions/workflows/verify.yml"><img src="https://github.com/starlash7/iruka/actions/workflows/verify.yml/badge.svg?branch=main" alt="main 브랜치의 자동 검사 결과"></a>
</p>

<p align="center">
  <a href="https://playiruka.space"><b>웹사이트</b></a> ·
  <a href="#이야기-구조">이야기 구조</a> ·
  <a href="#기능">기능</a> ·
  <a href="#아키텍처">아키텍처</a> ·
  <a href="#기술-스택">기술 스택</a> ·
  <a href="#시작하기">시작하기</a> ·
  <a href="#문서">문서</a>
</p>

<br>

이루카에서 독자는 AI 캐릭터와 대화하며 이야기의 주인공이 됩니다. 대화는 자유롭지만 이야기에는 회차와 갈림길이 있고, 독자는 작가가 쓴 여러 결말 중 하나에 도착합니다. 누구나 스튜디오에서 작품을 만들어 발행할 수 있습니다.

**장면은 모델이 쓰고, 이야기는 서버가 이끕니다.** 서버가 회차, 선택, 수치, 결말을 기록하고, 답변마다 모델이 할 일을 정하고, 독자가 보기 전에 그 답을 확인합니다. 어떤 모델이 쓰든 결말은 작가가 정한 규칙을 따릅니다.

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

## 아키텍처

### 이야기 인텔리전스 레이어

<img src="docs/assets/readme-engine-ko.webp" alt="이야기 인텔리전스 레이어. 답변마다 파악, 연출, 검사의 세 단계를 거친 뒤 서버가 기록하고 독자에게 보여 준다">

모든 답변은 세 단계를 거치고, 단계마다 파일이 하나씩 있습니다.

| 단계 | 하는 일 | 코드 |
|---|---|---|
| 파악 | 독자가 지나온 길을 따라가며 현재 회차, 고른 길, 수치를 계산하고, 이 장면에 닿는 기억과 설정을 고릅니다 | [understand.ts](server/chat/engine/understand.ts) |
| 연출 | 회차 열기, 진행, 결말로 잇기처럼 이번 답의 할 일을 하나 정하고, 필요한 내용을 한 요청에 맞춥니다 | [direct.ts](server/chat/engine/direct.ts) |
| 검사 | 독자가 보기 전에 답 전체를 확인하고, 수치, 회차, 결말을 작가가 정한 규칙으로 확정합니다 | [check.ts](server/chat/engine/check.ts) |

### 장기 기억

<img src="docs/assets/readme-memory-ko.webp" alt="장기 기억. 길을 따라 기억을 남기고, 장면에 필요한 것을 정한 순서로 골라 다음 답변에 넣는다">

여섯 번 주고받을 때마다 관계, 약속, 알게 된 것, 사건을 짧은 기억으로 남깁니다. 기억은 길마다 따로 있어서 갈림길로 돌아가면 다른 길의 기억은 빠집니다. 독자는 기억을 열어 보고, 고치고, 지울 수 있습니다.

### 품질

변경할 때마다 실제 API로 이야기를 끝까지 읽고, 주요 화면을 실제 브라우저로 엽니다. 실제 모델로 읽다가 문제를 찾으면 새 검사로 만들고, 고치기 전에 그 검사가 실패하는지 먼저 확인합니다.

### 측정값

| 항목 | 결과 |
|---|---|
| 핵심 동작 검사 | 55개, 변경할 때마다 실행. 작가의 글을 묻는 질문은 비공개 원고로 따로 실행 |
| 첫 글자가 나올 때까지 | 중앙값 3.7초, 가장 느릴 때 10.6초 |
| 모델 비용 | 답변 1,000번에 $1.08 |

기본 모델인 Claude Haiku 5.5로 같은 작품을 레이어가 있을 때와 없을 때 각각 읽었습니다. 양쪽 모두 작가가 쓴 자료를 전부 받고, 독자에게서 같은 말을 들었습니다.

| 같은 모델, 같은 작품 | 레이어 있음 | 모델만 |
|---|---|---|
| 메시지 20번 안에 결말에 도착 | **100%** | 88.3% |
| 작가의 규칙에 맞는 결말에 도착 | **100%** | 83.3% |
| 아주 긴 대화의 첫머리에 독자가 한 말을 기억 | **70%** | 5% |
| 앞 장면과 어긋난 답변 | 14.1% | **10.4%** |
| 앞에 나온 순간을 되풀이한 답변 | 6.2% | **1.1%** |

<sub>2026-12-24에 쟀습니다. 첫 글자 시간과 비용은 답변 16번에서 나왔습니다. 비교는 이야기를 한쪽에 60번씩 읽은 결과이고, 그중 20번씩은 다른 모델이 채점했으며, 기억은 질문 20개로 확인했습니다. 마지막 두 줄이 다음에 고칠 부분입니다. [방법, 오차 범위, 한계](docs/ARCHITECTURE.ko.md#레이어가-있을-때와-없을-때).</sub>

전체 구성, 요청 하나의 처리 순서, 모델이 읽는 내용, 데이터 구조, 알려진 한계는 [아키텍처 문서](docs/ARCHITECTURE.ko.md)에 있습니다.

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

로그인과 AI 응답에는 키가 필요합니다. [로컬 설정](docs/LOCAL_SETUP.md)을 참고하세요.

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 화면과 API를 함께 실행 |
| `npm run eval` | 이야기 진행, 공개 범위, 펄 사용 등 핵심 동작 검사 |
| `npm run eval:screens` | 주요 화면을 실제 브라우저로 열어 깨진 배치 검사 |
| `npm test` | 전체 테스트 |
| `npm run build` | 타입 검사와 배포용 빌드 |
| `npm run format` | 코드 서식 정리(CI가 확인) |

### 폴더 구조

```
src/         화면
server/      API, 이야기 엔진, 모델 연결
api/         대화, 탐색, 스튜디오의 요청 처리
seed/        공식 작품의 공개 정보와 대역 비공개 설정
public/      그림, 글꼴, 음악
migrations/  데이터베이스 스키마(대화 테이블은 supabase/)
contracts/   펄 장부의 공개 기록
eval/        핵심 동작 검사
tests/       테스트
scripts/     로컬 설정, 작품 등록, 그림 생성
docs/        문서
```

## 문서

- [현재 범위](docs/CURRENT_SCOPE.md): 제품 방향과 운영 중인 기능
- [기능 지도](docs/FEATURE_MAP.md): 기능별 코드 위치
- [디자인](design.md): 색, 글자, 화면 규칙
- [운영과 배포](docs/DEPLOYMENT.md): 환경변수와 배포 순서
- [결정 기록](docs/decisions/README.md): 날짜별로 남긴 결정과 이유
- [작업 규칙](AGENTS.md): 기여할 때 지킬 것

## 라이선스

코드는 [MIT 라이선스](LICENSE)입니다. 작품 원고와 그림, 로고는 여기에 들지 않으며 [모든 권리를 보유합니다](CONTENT-LICENSE.md).
