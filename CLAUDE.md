# CLAUDE.md — Iruka Working Rules

This codebase is yours: what it's for and how it's built are your call, and you'll keep building on it.
기존 구조에 덧붙이기만 하지 말고 중복과 관련 결함을 함께 정리한다. 예외와 보고 규칙은 AGENTS.md의 Ownership을 따른다.

AGENTS.md와 docs/pivot/CURRENT_SCOPE.md를 먼저 읽는다. ZIP 원문이나 archive의
TCG/지갑/결제/성인인증 지시로 최신 범위를 확대하지 않는다.

- 한국어 스토리 중심 작품 플랫폼. 캐릭터 단독 대화와 내부 mode 데이터는 보존한다.
- 후속 A–D 소유권·대기 계약은 plans/integration-next.md를 따른다.
- React/Vite, Privy Google·이메일·지갑 로그인, 흰색·핑크 브랜드를 사용한다.
- 작품 탐색·제작·대화와 펄을 통합한다. 펄 장부는 매시간 GIWA에 앵커링하고 충전은 GIWA로 받는다(decisions/2026-11-24-giwa-onchain-ledger.md).
- 후속 승인된 계정/지갑 기능은 보존하되 채팅 이용 조건으로 요구하지 않는다.
- 성인/19/성인인증, 실제 상품 결제/환불/정산/신고 관리 제외.
- karpathy-guidelines 기반의 단순한 코드. Ponytail은 명시적 요청 없이는 사용하지 않는다.
- sprint.md, 관련 코드/FEATURE_MAP/제품 문서를 읽고 UI는 design.md를 따른다.
- 기존 의존성을 우선한다. 불필요한 카피/추상화를 추가하지 않는다.
- 승인된 기능 제거는 참조 확인 후 수행하고 과거 문서는 archive로 보존한다.
- normal edit는 focused test, 완료 전 npm test와 npm run build를 실행한다.
- 지침 수정은 evals/ 수동 사례와 실제 관찰 결과를 남긴다.
- 추론 강도(effort)는 high가 아니라 medium부터 쓰고, medium으로 안 될 때만 올린다.
- 작업은 끝까지 한 번에 한다. 중간 진행 보고(토큰 20~30% 추가)는 빼고 결과, 막힌 점, 결정 사항만 보고한다.
- 서브에이전트는 꼭 필요할 때만 쓴다.
- 세션 중간에 시스템 프롬프트나 지시 파일(CLAUDE.md, AGENTS.md 등)을 고치지 않는다. 작업이 요구할 때만 예외다.
- 안 쓰는 메모와 중복 규칙은 지운다.
- 현재 브랜치 유지, draft PR만. main push/merge, 배포, 유료 API 호출, 비밀값 커밋 금지.
