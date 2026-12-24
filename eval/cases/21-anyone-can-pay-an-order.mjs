import { encodeAbiParameters, encodeEventTopics } from 'viem';
import { createLedgerChain } from '../../server/chain/client.ts';
import { irukaLedgerAbi } from '../../src/shared/irukaLedgerAbi.ts';
const address = (digit) => `0x${digit.repeat(40)}`,
  order = (digit) => `0x${digit.repeat(64)}`;
const ledger = address('a'),
  vault = address('b'),
  stranger = address('c'),
  tx = order('9');
/** A purchase event as it appears in a transaction receipt. */
const paid = (from, orderId) => ({
  address: from,
  topics: encodeEventTopics({
    abi: irukaLedgerAbi,
    eventName: 'PearlPurchased',
    args: { orderId, payer: vault },
  }),
  data: encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [address('0'), 10n ** 15n]),
  blockNumber: '0x5',
  blockHash: order('8'),
  transactionHash: tx,
  transactionIndex: '0x0',
  logIndex: '0x0',
  removed: false,
});
export default {
  title: '독자의 주문은 Flap 볼트나 스마트 지갑이 대신 내도 인정된다',
  input:
    '볼트로 보낸 거래 하나가 이루카 컨트랙트에서 주문 1과 2를 결제했다. 같은 거래에 남의 컨트랙트가 흉내 낸 주문 3의 결제 기록도 있다.',
  expected: '주문 1과 2는 각각 결제로 읽히고, 주문 3과 결제한 적 없는 주문 4는 거절된다.',
  criteria: {
    paidThroughVault: '볼트를 거친 주문 1이 0.001 BNB 결제로 읽히는가?',
    everyOrderInOneTransaction: '같은 거래의 주문 2도 읽히는가?',
    forgedEventRefused: '다른 컨트랙트가 흉내 낸 주문 3은 거절되는가?',
    unpaidOrderRefused: '거래에 없는 주문 4는 거절되는가?',
  },
  async run() {
    const receipt = {
      status: '0x1',
      to: vault,
      from: stranger,
      contractAddress: null,
      transactionHash: tx,
      blockHash: order('8'),
      blockNumber: '0x5',
      transactionIndex: '0x0',
      cumulativeGasUsed: '0x1',
      gasUsed: '0x1',
      effectiveGasPrice: '0x1',
      type: '0x0',
      logsBloom: '0x',
      logs: [paid(stranger, order('3')), paid(ledger, order('1')), paid(ledger, order('2'))],
    };
    // The chain client talks JSON-RPC over fetch; this answers with the receipt above.
    const appFetch = globalThis.fetch;
    globalThis.fetch = async (_url, init) => {
      const { id, method } = JSON.parse(init.body);
      return Response.json({
        jsonrpc: '2.0',
        id,
        result: method === 'eth_getTransactionReceipt' ? receipt : '0x5',
      });
    };
    try {
      const chain = createLedgerChain({
        chainId: 97,
        rpcUrl: 'http://rpc.local',
        contract: ledger,
        explorerUrl: '',
        checkpointIntervalMs: 0,
        creatorShareBps: 5000,
        confirmations: 1,
      });
      const read = (id) => chain.readPurchase(tx, order(id)).catch(() => null),
        refused = async (id) => (await read(id)) === null;
      const first = await read('1');
      return {
        paidThroughVault:
          first?.orderId === order('1') && first.asset === 'BNB' && first.value === 10n ** 15n,
        everyOrderInOneTransaction: (await read('2'))?.orderId === order('2'),
        forgedEventRefused: await refused('3'),
        unpaidOrderRefused: await refused('4'),
      };
    } finally {
      globalThis.fetch = appFetch;
    }
  },
};
