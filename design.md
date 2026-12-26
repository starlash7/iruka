# Iruka Design

방향: 밝고 차분한 한국어 AI 캐릭터·스토리 채팅. Iruka 흰색·핑크 브랜드를 사용한다. 탐색·제작·대화·계정 화면을 같은 제품 흐름으로 연결한다.

## Visual system
색은 `src/styles.css`의 `:root` 표에만 적고, 화면에서는 역할 이름으로 부른다. 화면마다 색 코드를 적으면 비슷한 분홍이 계속 늘어난다. 버튼, 입력칸, 그림자도 같은 이유로 한 곳에서만 정한다(`eval/cases/46`이 검사한다).

| 이름 | 색상 | 쓰는 곳 |
|---|---|---|
| `page` / `surface` / `fill` | #FCFAFB / #FFFFFF / #F3EDF0 | 바탕 / 카드와 입력칸 / 탭 바탕, 못 누르는 버튼 |
| `ink` / `muted` / `subtle` | #18181B / #716A76 / #978D99 | 본문 / 설명 / 흐린 글 |
| `action-ink` | #684652 | 링크, 보조 버튼 글자, 키보드 초점 |
| `line` / `line-strong` | #EEE7EB / #DCB8CA | 얇은 선 / 눌러 볼 수 있는 선 |
| `accent` / `accent-strong` / `accent-ink` | #FF2D7A / #E8005F / #C2185B | 주 버튼 / 그 위에 마우스 / 분홍 글자 |
| `accent-line` / `accent-fill` / `accent-soft` | #FFC4DA / #FFE3EE / #FFF0F5 | 분홍 선 / 고른 칩 / 옅은 분홍 바탕 |
| `danger` / `success` / `success-soft` | #B42318 / #1D7A4D / #EFFAF3 | 오류 / 완료 / 완료 바탕 |
| `night` / `gold` | #120A0F / #FFE2A1 | 그림 위 어두운 막 / 어두운 그림 위 강조 글 |

- 버튼은 `src/ui/Button.tsx` 하나로 만든다. 링크도 같은 `ui-button` 이름을 쓴다. `npm run eval:screens`가 크기를 잰다.
  - 크기: `lg` 48px·16px 화면의 가장 큰 행동 하나, 기본 44px·14px, `sm` 36px·13px 카드와 줄 안(터치 화면에서는 44px). 그림만 있는 버튼은 `icon`.
  - 종류: `primary` 분홍 바탕, `secondary` 흰 바탕과 선, `ghost` 바탕 없음.
- 목록을 거르거나 하나를 고르는 줄은 `reader-chips` 칩이다. 고르면 `accent-fill` 바탕이 된다.
- 한 화면의 부분을 오가는 줄은 `Tabs`나 `work-section-nav`다. `fill` 바탕 위에 열린 부분만 흰색이고, 넘치면 접지 않고 옆으로 민다.
- 입력칸은 `ui-field`(이름표와 칸)나 `ui-input-box`(검색, 댓글, 대화 입력처럼 버튼과 한 상자에 든 칸)로 만든다. 모양은 `src/styles.css`에만 적는다: 칸 48px·모서리 12px, 상자 모서리 22px, `line-strong` 선, 누르면 `accent` 선과 옅은 고리. 글자는 14px, 터치 화면은 16px이다.
- 아이콘은 `src/ui/icons.tsx` 한 벌만 쓴다. 누르는 것은 굵은 선, 읽는 것과 지금 열린 메뉴는 채운 모양, 빈 화면은 두 톤이다. 없는 아이콘은 `scripts/media/icons.mjs`에 이름을 더해 다시 그린다. 여러 벌을 섞으면 굵기와 모서리가 달라 초안처럼 보인다. 모델 이름 옆에는 만든 회사의 로고(`ModelLogo`)를 붙이고, 다른 곳에는 쓰지 않는다. 제휴로 읽힐 수 있기 때문이다(`eval/cases/50`이 검사한다).
- 목록에서 고르는 것은 `Select`(`src/ui/Select.tsx`)로 만든다. 칸이 좁으면 `chip`을 쓰고, 값·준비 중 같은 말은 `note`로 오른쪽에 적는다. 되돌릴 수 없는 일은 `Confirm`으로 되묻는다. 브라우저가 그리는 `<select>`와 `window.confirm`은 컴퓨터마다 모양이 달라 쓰지 않는다. 체크 표시, 미끄럼 막대, 숫자칸 모양도 `src/styles.css`에만 있다(`eval/cases/49`가 검사한다).
- 그림자는 이름 다섯 가지만 쓴다. `sm` 바탕에 놓인 카드, `md` 떠오른 카드와 표지, `lg` 화면 위에 뜬 창, `art` 어두운 그림 위, `accent` 분홍 위. 고른 것의 고리는 `--ring`이다.
- 대화 화면은 작품 그림이 주인공이다. 배너가 배경에 비치고(막은 가장 옅은 곳이 40% 이하), 첫 장면과 끝난 회차 카드에도 나온다. 그림 위의 글은 어두운 판이나 흰 카드 위에 둔다.
- 언어 버튼은 맨 위 줄의 알림 왼쪽 한 곳에만 있다.
- 배경 음악은 독자가 누를 때만 나온다. 곡은 CC0만 쓰고 `src/features/media/storyMusic.json`과 `CONTENT-LICENSE.md`에 출처를 같이 적는다(`eval/cases/48`이 검사한다).
- 큰 surface 22px, control 18px, primary button/chip은 full-pill.
- dark luxury, 거친 금융 테이블 형태를 피한다.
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
