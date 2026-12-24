# Astryx 도입, 레퍼런스 조사, LLM 연결

사용자는 Meta Astryx UI/UX 채택과 Craft Anything을 이용한 서버 재구성을 요청했다(2026-11-10).
확인 질문에 "기반 먼저, 화면별 순차 전환", 서버는 "LLM 붙이기", 조사 대상은
Crack·BubbleChat·BabeChat·EdenChat이라고 답했다.

## 결정

- 작업 기준은 `main`이 아니라 피봇 최신 브랜치 `starlash7/fix-logged-in-pages`(f4760dc)다.
- Astryx는 UI 디자인 시스템이며 서버 코드가 없다. React 19로 올리고 UI에만 도입한다.
- 전환한 화면만 `IrukaTheme` 경계로 감싼다. 미전환 화면을 바꾸는 전역 reset은 전체 전환 뒤로 미룬다.
- design.md의 44px 터치 기준에 맞춰 Astryx 기본 control 높이를 44px로 둔다.
- Craft Anything은 라이브러리가 아니라 대상을 관찰하는 도구다. clean-room 모드의 공개 화면 캡처와
  로컬 화면 3폭 확인에만 사용했다. Deep 모드, `rebuild`, 에이전트 앱 등록(`setup`)은 실행하지 않았다.
- 서버 동작 비교는 공개 도움말에 근거한다. 결과는 docs/archive/reference/2026-11-10-character-chat-reference.md.
- 실제 모델은 계속 기본 비활성화다. 유료 호출, 키 입력, 배포는 하지 않았다.

## 미해결 입력

- 붙일 LLM 제공자와 모델. 대화별 모델 선택은 사용자 결정(2026-11-11, EdenChat처럼)으로 구현했다. 현재 어댑터는 OpenAI gpt-5.4-mini 하나다.
- 대화별 모델을 서버(DB)에 저장할지 여부. 지금은 이 기기의 브라우저에만 기억한다.
- 서버 API 키 발급과 보관 위치.
- 입력/출력 안전 서비스. 로컬 정규식 검사는 운영 정책이 아니다.
- 크레딧 정책: 무료 지급량·주기, 모델별 예약량과 사용량 차감식.
- 자동 장기 기억(요약 주기, 사용자 수정), 재생성 지침, 모델이 만드는 추천 답변을 범위에 넣을지 여부.
- Astryx 다음 전환 화면 순서. 제안은 plans/astryx-migration.md.
- BubbleChat 공식 웹 주소 또는 조사 방법.
