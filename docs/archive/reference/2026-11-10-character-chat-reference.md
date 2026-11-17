# 캐릭터 채팅 레퍼런스 조사 — 2026-11-10

상태: 조사 기록. 구현 지시가 아니다. 사용자 지정 대상: Crack, BubbleChat, BabeChat, EdenChat.

## 방법과 한계

- Craft Anything CLI 0.6.0(SHA256 검증, 워크스페이스 전용 설치)을 clean-room 모드로 사용했다.
  새 비공개 브라우저의 비로그인 방문자 화면만 1440/768/390px로 기록했다. 대상의 HTML, CSS 규칙,
  스크립트, 요청은 읽지 않았다. 로그인, 메시지 전송, 결제, 가입은 하지 않았다.
- 캡처: Crack(`crack.wrtn.ai`), BabeChat(`babechat.ai`), EdenChat(`www.eden-chat.com`).
  원본은 `.context/reference-study/`에만 두고 커밋·배포하지 않는다.
- BubbleChat(Bubble Tap)은 앱스토어 등록만 확인했고 공식 웹 주소를 찾지 못해 캡처하지 않았다.
- 서버 동작은 화면으로 확인할 수 없다. 아래 기능 표는 EdenChat 8쪽, BabeChat 3쪽의 공개 도움말에
  적힌 내용이다. "미확인"은 읽은 쪽에 없다는 뜻이며 기능이 없다는 뜻이 아니다. Crack과 BubbleChat의
  서버 동작은 조사하지 못했다.
- 경쟁 서비스의 자산, 문구, 소스, 성인 기능은 구현 입력이 아니다.

## 화면 관찰 (비로그인 첫 화면)

| 대상 | 관찰 |
|---|---|
| Crack | 밝은 배경, Pretendard, 본문 14px, radius 12px/pill. 취향 선택 안내가 첫 화면을 덮는다 |
| BabeChat | 어두운 배경, Pretendard, 주제별 가로 작품 줄 12개 이상, 본문 폭 1120px |
| EdenChat | 밝은 배경, Pretendard, radius 8–24px/pill, 인기·신작 줄과 기획전 배너 |

Iruka는 흰색·핑크, Pretendard, 22px/18px/pill을 유지한다. 세 곳 모두 Pretendard와 pill control을
쓰는 점만 현재 design.md와 겹친다.

## 도움말에 적힌 서버 동작과 Iruka 현황

| 항목 | EdenChat | BabeChat | Iruka 현재 |
|---|---|---|---|
| 작품 설정 | 프로필, 상세 설정(배경·세계관·분위기·상태창 양식), 미디어, 시작 상황 여러 개, 추천 페르소나, 로어북 | 이름 20자, 소개 500자, 상세 7,000자, 첫 상황 1,000자·첫 대사 500자, 시작 상황 추가 3개, `{{char}}`/`{{user}}` 치환 | systemPrompt, characterSettings, openings(프롤로그·첫 대사·숨김 문맥), examples, outputRules, statusTemplate, endings |
| 로어북 | 키워드 감지 시 프롬프트 반영. 한도 미확인 | 동시 5개, 항목 500자, 키워드 5개·20자, 상위 우선 | 리터럴 키워드, 최근 6개 메시지+입력 검색, priority, 1,000토큰 예산, alwaysOn |
| 장기 기억 | 5–10턴마다 자동 요약, 요약 지침 작성, 사용자 수정 가능 | 미확인 | 고정 메모 5개(사용자 수정). 요약은 문맥 초과 시 작업 등록, 실행은 기본 비활성, 수정 불가 |
| 페르소나/유저노트 | 추천 페르소나, 유저노트 | 페르소나, 캐릭터별 유저노트 | 페르소나 CRUD와 대화별 스냅샷, 고정 메모 |
| 모델 선택 | 대화마다 선택, 재생성 때 모델 변경, 턴별 자동 교체 | 미확인 | 턴 요청에 model id, `/api/models` 목록. 실행 어댑터는 하나만 주입 |
| 메시지 조작 | 재생성(지침 입력), 사용자·캐릭터 메시지 수정, 추천 답변 | 추천 답변 최대 3개 | 재생성, 수정, 분기, 삭제. 시작 상황의 작성자 추천 답변. 모델이 만드는 추천 답변 없음 |
| 구조화 출력 | 상태창 양식, 이미지 코드/링크 | 감정 이미지 100개, 비공개 이미지 | 상태 블록, 이미지 코드, 엔딩 마커 |
| 과금 | 입력/출력 토큰 기준, 답변별 비용 확인, 인증 계정 일 10회 무료 | 미확인 | 턴 예약 후 사용량 기반 실차감, 실패 반환. 테스트 지급 1회 100 |

## Iruka 서버에 남은 차이

1. 여러 모델 연결: 턴 요청의 model id는 정책 선택에만 쓰이고 생성은 주입된 어댑터 하나가 처리한다.
   두 번째 모델을 붙이려면 model id별 어댑터 선택이 필요하다.
2. 자동 장기 기억: 일정 턴마다 요약하고 사용자가 고칠 수 있는 흐름이 없다.
3. 재생성 지침과 모델이 만드는 추천 답변: 턴 요청 계약(content, parentMessageId, model)에 없다.
4. 답변별 사용량 표시와 무료 지급 주기: 정책이 정해지지 않았다.

실제 모델, 키, 안전 정책, 크레딧 정책은 decisions/2026-11-10-astryx-reference-llm.md의 미해결 입력이다.

## 출처

- https://docs.channel.io/edenchatguide_ko (에덴챗이 뭔가요, 채팅 시작하고 대화하기, 작품 만들기 기초 요약, AI 모델 고르기, 장기기억, 상세 설정)
- https://docs.channel.io/babechat (베이비챗이란, 나만의 AI 캐릭터 제작하기, 로어북)
- https://apps.apple.com/us/app/id1637782167 (버블챗)
- https://github.com/storytold/craft-anything (도구)
