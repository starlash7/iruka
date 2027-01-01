# Eval

핵심 기능이 실제로 되는지 예/아니오로만 판정한다.

```
npm run eval          # 전체, 통과율 출력. 하나라도 실패하면 종료 코드 1
npm run eval -- 02    # 파일 이름에 02가 들어간 케이스만
npm run eval:safe     # 같은 케이스를 샌드박스 안에서. AI나 남이 짠 코드를 처음 돌릴 때
npm run eval:screens  # 주요 화면을 진짜 크롬으로 열어 넘침·겹침을 찾고 사진을 남김(약 1분)
npm run eval:live     # 실제 모델의 답을 다른 모델이 채점. 그냥 돌리면 무료 연습, --live를 붙이면 유료
npm run eval:compare  # 이야기 레이어가 있을 때와 없을 때의 비교. 무료 연습이 기본, --live를 붙이면 유료(약 $8)
```

실제 원고는 비공개 저장소에 있어서, 그냥 돌리면 대역 원고(`seed/works`)로 앱의 동작만 확인하고 작가의 글을 묻는 질문은 건너뛴 수를 적는다.
원고, 추천 답변 방향, 결말, 프롬프트에 닿는 변경은 실제 원고로도 돌린다. 비공개 저장소에만 있는 케이스 2개(29, 60)도 함께 돈다.

```
IRUKA_STORIES=~/iruka-stories npm run eval
```

실제 API, DB(메모리), 시드 작품, 브라우저 API 클라이언트를 그대로 쓴다. 유료 모델의 응답, 로그인 토큰 확인,
체인(`fakeChain.mjs`)만 대본으로 바꾼다. 그래서 실제 모델이 지시를 잘 따르는지와 화면 배치는 `npm run eval`이 판정하지 못하고, 아래 둘이 맡는다.

`eval:screens`는 앱을 실제로 빌드해 360·390(터치)·1280·1920 폭, 한국어·영어로 연다. 옆으로 넘침, 잘린 글과 안내 문구, 컴퓨터에서 머리·본문·푸터의 선이 다르거나 줄 끝 표지가 잘린 것, 반쯤 빈 줄, 겹친 카드, 덮이거나 화면 밖이라
못 누르는 버튼, 44px보다 작은 터치 영역, 누르면 아이폰이 화면을 키우는 작은 입력칸, 안 나오는 그림, 콘솔 오류를 찾는다.
보낸 말을 고치거나 답을 지운 뒤에도 이야기가 이어지는지, 답을 기다리는 동안 내 말이 보이는지는 직접 눌러 본다(`chat-change`). 상태창의 값을 눌러 바뀐 장면으로 갔다가 돌아오고 목록을 닫는 것도 눌러 본다(`chat-status`). 대화 한 줄을 일부러 깨뜨려 백지 대신 안내가 나오고 새로고침으로 돌아오는지 본다(`screen-guard`). 브라우저에 옛 목록이 남았을 때, Chrome이 화면을 번역할 때, 앱 파일을 받지 못했을 때도 백지가 되지 않는지 본다(`guard-`). 스튜디오에서 초안을 지우면 그 초안만 사라지는지도 눌러 본다(`studio-clear`). 모델을 키보드만으로 고르고 댓글을 지우는 것도 눌러 본다(`pick-model`). 작품 페이지의 탭이 읽는 위치를 따라오는지(`work-parts`), 언어를 바꾸면 작품도 그 언어판으로 바뀌고 두 언어판이 섞이지 않는지(`one-language`)도 본다. 시작할 때 화면을 일부러 망가뜨려 못 잡으면 멈춘다.

`npm run eval:roam`(약 1분)은 열한 명이 각자 다른 화면에서 보이는 것을 아무 순서로나 누르고, 쓰고, 뒤로 간다. 연결이 끊기거나 화면이 번역되는 사람도 있다. 백지, 오류 안내, 콘솔 오류, 멈춤, 없는 페이지로 가는 링크가 나오면 그때까지 누른 것을 함께 적는다. 누르는 순서가 매번 조금씩 달라 CI에는 넣지 않았다. 화면을 크게 바꾼 뒤와 보여 줄 일을 앞두고 `npm run eval:roam -- 50 2`처럼 번호를 바꿔 몇 번 돌린다.
사진은 `.context/screens`에 남는다(커밋 안 됨). 색이나 균형이 어색한지는 판정하지 못하므로 바꾼 화면은 사진을 직접 본다.
크롬이 필요하고 없으면 `CHROME_PATH`로 알려 준다. 로그인 창(Privy)은 가짜로 바꾸므로 실제 로그인은 따로 확인한다.

`eval:live`는 한국어와 영어 작품을 8번씩 읽고, 쓰는 모델과 다른 모델이 예/아니오 7개로 채점한다. 채점자가 일부러 망친 대화를 놓치거나
멀쩡한 대화를 떨어뜨리면 시작하지 않는다. `--live`는 돈이 들어 사용자가 요청할 때만 쓰고, 키는 환경변수로만 받으며, 40번 호출에서 멈춘다. 첫 글자까지 걸린 시간, 비용, 통과한 질문 수를 `eval/live/latest.json`에 남기며, README와 아키텍처 문서의 숫자도 그때 함께 고친다(케이스 43이 비교한다).
같은 모델도 답이 매번 다르므로 한 번의 결과로 좋아졌다고 단정하지 않는다. 그래서 완료 기준과 CI에는 넣지 않는다.

`eval:compare`는 같은 모델, 같은 원고, 같은 독자의 말로 레이어가 있을 때와 없을 때를 견준다. 작품, 횟수, 질문은 `eval/live/comparePlan.mjs`에 돈을 쓰기 전에 정해 두고 결과를 본 뒤에는 바꾸지 않는다. 바꾸면 앞 결과와 이어지지 않는다. `--live --pilot`으로 준비가 한쪽에 불리하지 않은지 대화를 직접 읽고, `--live`로 본 실행을 한다. 끝난 대화는 `.context/compare/`에 남아 멈춰도 이어서 하고, 쓴 돈은 여러 번 돌려도 합쳐서 $11.5에서 멈춘다. 결과는 `eval/live/compare.json`에 남는다.

`eval:safe`는 인터넷, 홈 폴더의 키, `.env`, 프로젝트 쓰기를 막고, 정말 막혔는지 먼저 확인한 뒤에만 실행한다. 베타 도구(sandbox-runtime)라
완료 기준과 CI는 `npm run eval`이고, 배포와 실제 키를 쓰는 명령은 여기서 돌리지 않는다. 리눅스에는 bubblewrap, socat, ripgrep이 필요하다.

| 케이스 | 지키는 것 |
|---|---|
| 01-story-reaches-ending | 회차 → 갈림길 → 조건에 맞는 결말 |
| 02-stalled-episode-moves-on | 회차가 늘어지면 6번째 응답에서 넘어감 |
| 03-private-settings-stay-private | 작가의 비공개 설정이 독자에게 새지 않음 |
| 04-pearls-charged-once | 성공한 응답에만 펄 차감 |
| 05-chats-show-work-art | 대화 목록·화면의 작품 그림 |
| 06-ending-card-shows-text | 본 결말의 글만 보이고 못 본 결말은 숨김 |
| 07-featured-works-are-written | 먼저 보여줄 세 작품의 원고와 모든 결말 |
| 08-choice-words-are-not-secret | 이미 보인 선택지 문구는 유출로 막지 않음 |
| 09-every-seed-is-written | 시드 작품 전체의 원고와 모든 갈림길 |
| 10-shared-links-show-the-work | 첫 화면과 작품별 공유 미리보기, 사이트맵 |
| 11-author-steers-suggestions | 작가가 회차마다 정한 추천 답변 방향 |
| 12-creator-sees-where-readers-stop | 작품 전체의 시작·결말·멈춘 회차 집계 |
| 13-try-before-login | 로그인 없는 체험, 한도, 로그인 뒤 이어 하기 |
| 14-browsing-stays-fresh | 홈 줄 구성과 같은 와이파이에서의 요청 한도 |
| 15-screens-use-our-own-art | 빈 화면과 장르 그림이 우리 작품에서 나오고 가벼움 |
| 16-screens-lead-with-art | 홈 줄마다 다른 배치, 이야기마다 한 언어판만, 모든 작품의 큰 배너 |
| 17-chat-shows-who-speaks | 지금 말하는 캐릭터의 그림 |
| 18-voice-and-motion-wait-for-files | 음성과 움직이는 표지는 파일이 있을 때만 |
| 19-chat-shows-only-the-story | 대화 화면에는 이야기와 입력창만 |
| 20-pay-and-claim-on-chain | BNB·USDT 충전, 유료 펄만 세는 정산, 한 번만 지급, 구글·지갑 로그인 |
| 21-anyone-can-pay-an-order | Flap 볼트나 스마트 지갑이 대신 낸 주문도 인정, 흉내 낸 기록은 거절 |
| 22-english-reader-can-finish | 영어 작품의 원고, 네 결말, 영어 응답 지시 |
| 23-home-opens-light | 화면 크기별 그림, 나눈 글꼴, 막힌 안내 링크 없음 |
| 24-claude-answers-the-reader | 기본 모델이 Claude이고 속생각은 숨기며, 본문 없이 끝난 답은 한 번 더 묻는다 |
| 25-last-scene-leads-to-the-ending | 마지막 장면이 매듭지어진 채 뒤에 뜰 결말로 이어지고, 결말 문장을 두 번 보이지 않음 |
| 26-status-stays-in-its-box | 상태창 글이 이야기 본문에 섞이지 않음 |
| 27-suggestions-are-ready-to-send | 추천 답변은 끊기지 않은 독자의 말이고 장면의 언어로 나옴 |
| 28-shown-numbers-are-counted | 상태창에 보인 점수를 서버도 세어 결말과 어긋나지 않음 |
| 30-replies-follow-the-writing-rules | 모든 모델이 받는 집필 규칙과 긴 대화 끝의 확인 |
| 31-studio-points-out-weak-settings | AI가 놓칠 설정을 스튜디오가 발행 전에 짚어 줌 |
| 32-ending-can-be-shared-as-a-picture | 결말을 흘리지 않는 공유 그림, 기기별 공유 방법 |
| 33-reader-returns-to-the-fork | 결말 뒤 갈림길로 돌아가 다른 결말까지 가고, 처음 결말도 남음 |
| 34-creator-fixes-where-readers-stop | 독자가 멈춘 회차와 그 회차를 고치는 버튼 |
| 35-anyone-can-check-the-ledger | 로그인 없이 보는 공개 장부와 체인 대조 |
| 36-screen-follows-until-the-reader-looks-up | 읽는 자리를 지키는 자동 스크롤, 제목부터 보이는 결말 |
| 37-type-follows-one-scale | 모든 화면의 글자 크기·굵기·모서리 규칙 |
| 38-introduces-the-stories | 떠난 네트워크의 흔적이 없고 README가 이야기부터 소개 |
| 39-reads-in-english | 앱 화면과 서버 문장의 영어 짝, 언어 고르기 |
| 40-story-remembers-the-beginning | 문맥에서 빠진 약속과 선택도 전달되고, 갈래마다 따로이며, 독자가 고칠 수 있는 기억 |
| 41-live-replies-get-an-honest-grader | 실제 모델 채점이 허락 없이 돈을 쓰지 않고, 봐주는 채점자를 거절 |
| 42-only-the-scene-reaches-the-reader | 모델의 혼잣말, 되풀이한 지시, 점수 이름, 회차 표시, 결말 제목은 빼고 장면만 독자에게 전달 |
| 43-repository-is-easy-to-enter | 지금 쓰는 문서만 앞에 있고, 끊긴 링크가 없고, 문서의 숫자가 실제로 잰 값과 같고, 엔진 코드가 그림과 같은 세 단계이고, 배포 전 검사가 나머지 검사를 모두 기다림 |
| 44-comparison-is-fair | 레이어 있음/없음 비교에서 없는 쪽도 작가 자료를 모두 받고 같은 독자를 만나며, 봐주는 채점자를 쓰지 않고, 한도에서 멈추고, 끝난 대화에 돈을 두 번 쓰지 않음 |
| 45-author-clears-a-draft | 작가가 발행하지 않은 자기 초안만 지울 수 있고, 발행한 작품과 독자의 대화는 그대로 남음 |
| 46-one-role-one-look | 색, 버튼, 입력칸, 그림자를 한곳에서만 정하고 화면은 역할 이름으로 부름 |
| 47-chat-wears-the-story | 대화가 작품 그림으로 시작하고 회차가 그림으로 끝나며, 그림보다 먼저 시작한 대화도 공개된 그림만 빌려 옴 |
| 48-music-is-asked-for | 배경 음악은 정해 둔 배너 여섯 작품에만, 출처가 적힌 CC0 곡으로, 독자가 켤 때만 나옴 |
| 49-pickers-are-our-own | 선택 목록, 확인 창, 체크 표시, 미끄럼 막대, 숫자칸이 브라우저 기본 모양이 아니라 우리 것 |
| 50-one-icon-set | 아이콘은 한 벌, 모델에는 만든 회사의 로고, 주인은 권리 문서에 |
| 51-details-follow-the-guide | 누름 반응, 지우기 전 확인, 끝났다는 알림, 기다리는 표시를 한 곳에서 만들고, 마우스 모양이 휴대폰에 남지 않음 |
| 52-speech-is-told-from-narration | 지문, 인물의 대사, 독자의 행동과 말을 갈라 저마다 다른 모양으로 보이고 별표가 남지 않음 |
| 53-status-is-a-picture-to-press | 상태창의 값마다 뜻에 맞는 그림이 있고, 실제로 바뀐 장면만 되짚음 |
| 54-one-pink-brand | 파란 로고, 색조 필터로 칠한 그림, 쓰지 않는 그림과 CSS 클래스가 남지 않음 |
| 55-one-reader-cannot-run-up-the-bill | 답변 끊기 반복, 계정 늘리기, 이미지·초안 쌓기로 비용이나 디스크를 끝없이 쓰지 못함 |
| 56-manuscripts-stay-private | 공개 저장소에는 대역 원고만 있고, 실제 원고의 문장이 다른 파일에 없으며, 대역은 운영 DB에 들어가지 않음 |
| 57-stop-really-stops | 중단을 누르면 서버도 멈추고 펄이 돌아오며 남의 답변은 못 멈춤. API로 넘기는 서버가 API 옆에서 돎 |

## 케이스 추가

`cases/NN-이름.mjs` 하나가 케이스 하나다. `input`(실제 입력), `expected`(기대 결과), `criteria`(예/아니오 질문),
`run`(질문마다 `true`/`false`)을 내보낸다. 실제 원고가 있어야 답할 수 있는 질문의 이름은 `needsStories`에 적고, 앱의 동작을 보는 케이스는 `world.withPrivate`로 제 결말과 설정을 넣어 원고에 기대지 않는다. 원고의 문장이나 결말을 케이스에 옮겨 적지 않는다(케이스 56이 잡는다). 기준은 개수, 순서, 값, 존재 여부처럼 코드로 답할 수 있는 것만 쓴다.
실수를 고칠 때는 고치기 전에 케이스를 넣어 실패하는지 먼저 본다. 실패한 적 없는 케이스는 아무것도 증명하지 않는다.

2026년 10~11월의 수동 지침 평가는 [docs/archive/evals](../docs/archive/evals/README.md)에 있다.
