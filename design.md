# Iruka Design

방향: 밝고 차분한 한국어 AI 캐릭터·스토리 채팅. Iruka 흰색·핑크 브랜드를 사용한다. 탐색·제작·대화·계정 화면을 같은 제품 흐름으로 연결한다.

## Visual system
| 역할 | 색상 |
|---|---|
| App background | #FCFAFB |
| Surface / soft surface | #FFFFFF / #FFF8FB |
| Primary / hover | #F8C9DA / #F2B8CE |
| Accent (강조 버튼·링크) | #FF2D7A |
| Selected surface / action ink | #FFF0F5 / #684652 |
| Ink / muted / subtle | #18181B / #716A76 / #978D99 |
| Line | #EEE7EB |
| Success / warning / danger | #12B76A / #F79009 / #F04438 |

- 큰 surface 22px, control 18px, primary button/chip은 full-pill.
- 그림자는 부드러운 pink tint. dark luxury, 거친 금융 테이블 형태를 피한다.
- Pretendard / Inter / system sans. 읽기 쉬운 제목, 숫자는 필요 시 tabular-nums.
- 글자와 모서리는 아래 값만 쓴다. 화면마다 조금씩 다른 값이 쌓이면 어색해 보인다(`eval/cases/37`이 검사한다).
  - 굵기: 400 본문·설명, 500 메뉴·칩·태그·라벨, 600 버튼·항목 제목·강조, 700은 20px 이상 제목만.
  - 크기: 11, 12, 13, 14, 16, 18, 20, 24, 28, 32px. 이야기 본문은 독자가 정한 크기를 따른다.
  - 줄 간격: 1.3 제목, 1.5 화면 글, 1.7 긴 글. 자간은 따로 주지 않는다.
  - 모서리: 8, 12, 18, 22px과 알약.
- README와 아키텍처 문서의 도식은 `node scripts/docs/diagrams.mjs`로 그린다. 구조가 바뀌면 이 파일의 글을 고쳐 다시 그린다.
- 현재 로고의 비율/색상을 유지한다. 불필요한 새 이미지나 패키지를 만들지 않는다.

## Product interaction
- 한국어를 기본으로 짧은 라벨: 로그인, 계정, 탐색, 만들기, 대화.
- 화면 문구는 `t('한국어')`로 쓰고 `src/shared/english.ts`에 영어를 같이 적는다. 빠지면 빌드가 멈춘다. 서버가 보내는 문장은 `englishFromServer.ts`에 적는다(`eval/cases/39`가 검사한다). 영어는 한국어보다 길어지기 쉬우므로 모바일에서 잘리지 않는지 본다.
- 탐색/제작/대화는 실제 API와 연결한다. 개발 fixture는 명시적 로컬 설정에서만 쓴다.
- 계정/지갑 기능은 보존하되 대화 진입을 지갑으로 막지 않는다.
- 빈 수치나 가짜 크레딧을 실제 운영 수치로 표시하지 않는다.
- 현재 상태(준비, 미설정, 오류, 로그인)를 사실대로 보여준다.
- 로그인/계정은 일반 DOM. 지갑이나 3D가 없어서 사용이 차단되면 안 된다.
- 키보드 focus와 44px 이상 터치 영역을 유지한다. 터치 화면용 크기는 `src/ui/touch-targets.css` 한 곳에서 맞추고, 마우스 화면에서는 더 작아도 된다.
- 모바일은 단일 열, 긴 이름/이메일은 줄바꿈, 가로 넘침/겹침 없음.
- 새 애니메이션을 추가한다면 reduced-motion을 지원한다.

## Verification
흰색·핑크 인상, 짧은 한국어, 유효한 CTA, 명시적 disabled/error 상태,
데스크톱/모바일과 긴 계정 정보 표시를 확인한다. `npm run eval:screens`가 넘침·겹침·터치 영역을 검사하고 사진을 남긴다.
