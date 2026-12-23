# GIWA 온체인 장부

> 2026-12-23에 [BNB Chain 결정](2026-12-23-bnb-chain-payments.md)으로 바뀌었다. 아래는 기록이다.

사용자 요청(2026-11-24): 데이터와 정산이 GIWA 네트워크에서 확인되는 실제 플랫폼. 모든 대화를 체인에 쓰지는 않는다.

## 결정
- 1안: 펄 차감은 서버 장부(append-only)에서 즉시 처리하고, 매시간 장부 구간의 Merkle root를 GIWA `IrukaLedger`에 기록한다. 펄 토큰화(ERC-20)는 대화마다 트랜잭션이 생겨 제외했다.
- 충전: 서버가 주문 id를 발급하고 지갑이 `purchase(orderId)`로 GIWA ETH를 보낸다. 서버는 확정된 `PearlPurchased` 이벤트(주문·금액·컨트랙트 일치)를 읽은 뒤에만 펄을 지급한다. 대금은 즉시 treasury로 간다.
- 정산: 각 체크포인트 구간에서 완료된 턴의 순사용 펄을 작품별로 합산하고 크리에이터 몫(기본 50%)을 같은 Merkle 트리에 넣는다. 실제 출금은 하지 않는다.
- 검증: 사용자는 자기 내역, 크리에이터는 자기 정산의 증명을 받아 브라우저에서 leaf 해시·증명·체인의 root를 직접 대조한다.
- 체인에는 root, 구간, leaf 수만 올라간다. 사용자·작품은 keccak 태그로만 leaf 안에 들어가고, leaf는 본인에게만 공개된다.
- 네트워크: GIWA Sepolia. 배포는 `scripts/chain/deploy-ledger.ts --confirm`, 사용자 승인 후.

## 남은 입력
- 배포·키퍼 지갑 키와 테스트넷 ETH, 배포 승인.

## 배포 (2026-11-24)
- GIWA Sepolia `IrukaLedger` 0x557c3b419a916c2c1ecc201c20cd59ccfeb5dbab (owner·keeper·treasury = 운영 지갑 0x4c7A8e1732880Db7dBa8E142286Af784D44205Af).
- Railway `api`에 `IRUKA_LEDGER_ADDRESS`, `CHAIN_KEEPER_KEY` 설정. 첫 체크포인트(seq 0→5) 기록 확인.
- 운영 지갑 키는 운영자 로컬 비공개 파일과 Railway 변수에만 있다.
