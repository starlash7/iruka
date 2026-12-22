# UI illustrations — 2026-11-01

사용자 요청: 전체 UI/UX 디테일 개선 및 필요한 에셋 직접 제작·적용.
기존 승인 작품 29종과 로고는 교체하지 않았다. 새 에셋은 정적 제품 UI 전용이며 작품 이미지 코드/DB에는 등록하지 않는다.

| 파일 | 용도 | 제작 방식 | SHA-256 |
|---|---|---|---|
| public/illustrations/story-portal-v1.jpg | 홈 첫 배너 | built-in image_gen, 원본 PNG를 JPEG 85로 인코딩. 구성·색·크기 편집 없음. 1536×1024, 약 219KB | 5c66cf9067857b5ee07fa2be6a7d42bcf28015277d1217e339f2859d9434fdc3 |

새 에셋은 외부 작품·실존 인물·상표·얼굴을 참조하지 않았다. 모두 장식 이미지로 빈 alt를 사용하며 상태 설명은 DOM 텍스트로 제공한다.

## Final image prompt

Built-in `image_gen` 사용. CLI/API fallback 없음. 생성 전 `npm run build` 성공 확인.

> Use case: stylized-concept. Asset type: original atmospheric illustration for Iruka, a Korean story-chat platform, used on the RIGHT HALF of a pale pink website welcome banner. Generate a wide 3:2 landscape image. A delicate sculptural open ivory book floating above a soft rose-pink circular plinth, luminous pages curving into a thin winding ribbon, tiny pearlescent pink and lavender stars and a small translucent arched doorway suggesting a new story. Fine paper texture, beautiful premium editorial still-life, soft 3D paper craft mixed with subtle painterly shading, warm morning light, restrained and elegant. Background uniform very pale blush (#fff3f7) with gentle shadow. Objects grouped in center-right, edges clean and softly fading into blush. Strong clear silhouette readable at small mobile sizes. No people, no faces, no characters, no logos, no dolphins, no text, no letters, no watermarks. Avoid clutter, neon, dark backgrounds, childish toy appearance, metallic gold. This is a finished web UI illustration, not a screenshot or a mockup.

## 2026-12-22 교체

직접 그린 빈 화면 SVG 3종은 사이트 그림체와 맞지 않아 지웠다. 새로 생성하지 않고 이미 가진 그림만 다시 썼다.

| 파일 | 용도 | 원본 |
|---|---|---|
| public/illustrations/covers-*.webp | 빈 화면 | 우리 작품 표지 3장을 로그인 화면처럼 부채꼴로 합성 |
| public/illustrations/genres/*.webp | 장르 칩·태그 화면 | 그 태그가 달린 우리 작품의 캐릭터 프로필을 얼굴 중심으로 자름. 연결표는 src/ui/genreArt.ts |
| public/illustrations/profile-cover.webp | 내 계정 배경 | 「악역 영애는 차를 끓인다」 배너 |
| public/assets/iruka-icon-*.webp | 메뉴·빈 화면 | 기존 파란 3D 아이콘의 색만 브랜드 핑크로 바꿈 |
| public/brand/iruka-wordmark-small.webp, apple-touch-icon.png | 로고 글자, 홈 화면 아이콘 | 기존 로고를 비율 그대로 줄임 |
