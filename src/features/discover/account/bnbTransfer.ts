import {
  createPublicClient,
  getAddress,
  http,
  isAddress,
  parseEther,
  toHex,
  zeroAddress,
  type Hex,
} from 'viem';
import { activeChain as bnbTestnet } from './activeDeployment.ts';
import type { BnbWallet } from './walletTypes';

type BnbTransfer = {
  from: string;
  to: string;
  value: Hex;
};

export type BnbTransferReceipt = {
  explorerUrl: string;
  transactionHash: Hex;
};

type BnbTransferOptions = {
  onSubmitted?: (transactionHash: Hex) => void;
};

export class BnbTransferRevertedError extends Error {
  constructor() {
    super('BNB transfer reverted');
    this.name = 'BnbTransferRevertedError';
  }
}

const publicClient = createPublicClient({
  chain: bnbTestnet,
  pollingInterval: 500,
  transport: http(bnbTestnet.rpcUrls.default.http[0]),
});

export function parseBnbTransferAmount(amount: string) {
  try {
    const normalized = amount.trim();
    if (!/^(?:\d+(?:\.\d{0,18})?|\.\d{1,18})$/.test(normalized)) throw new Error();
    const value = parseEther(normalized);
    if (value <= 0n) throw new Error();
    return value;
  } catch {
    throw new TypeError('Enter a valid amount');
  }
}

export function getBnbTransferInputState(destination: string, amount: string) {
  if (!isAddress(destination.trim()) || destination.trim().toLowerCase() === zeroAddress) {
    return 'recipient';
  }
  try {
    parseBnbTransferAmount(amount);
    return 'ready';
  } catch {
    return 'amount';
  }
}

export function createBnbTransfer(from: string, to: string, amount: string): BnbTransfer {
  if (!isAddress(from) || !isAddress(to)) {
    throw new TypeError('Enter a valid address');
  }

  const sender = getAddress(from);
  const recipient = getAddress(to);
  if (recipient === zeroAddress) {
    throw new TypeError('Enter a valid address');
  }
  if (sender === recipient) {
    throw new TypeError('Use a different address');
  }

  return {
    from: sender,
    to: recipient,
    value: toHex(parseBnbTransferAmount(amount)),
  };
}

export function getSuccessfulBnbTransferHash(
  receipt: {
    status: 'success' | 'reverted';
    transactionHash: Hex;
  },
  replacementReason?: 'repriced' | 'cancelled' | 'replaced',
) {
  if (receipt.status !== 'success' || (replacementReason && replacementReason !== 'repriced')) {
    throw new BnbTransferRevertedError();
  }
  return receipt.transactionHash;
}

export async function waitForBnbNativeTransfer(transactionHash: Hex) {
  let replacementReason: 'repriced' | 'cancelled' | 'replaced' | undefined;
  const receipt = await publicClient.waitForTransactionReceipt({
    hash: transactionHash,
    onReplaced: ({ reason }) => {
      if (replacementReason !== 'cancelled' && replacementReason !== 'replaced')
        replacementReason = reason;
    },
  });
  const confirmedTransactionHash = getSuccessfulBnbTransferHash(receipt, replacementReason);

  return {
    explorerUrl: `${bnbTestnet.blockExplorers.default.url}/tx/${confirmedTransactionHash}`,
    transactionHash: confirmedTransactionHash,
  };
}

export async function sendBnbNativeTransfer(
  wallet: BnbWallet,
  destination: string,
  amount: string,
  options: BnbTransferOptions = {},
): Promise<BnbTransferReceipt> {
  const transaction = createBnbTransfer(wallet.address, destination, amount);
  await wallet.switchChain(bnbTestnet.id);
  const provider = await wallet.getEthereumProvider();
  const result = await provider.request({
    method: 'eth_sendTransaction',
    params: [transaction],
  } as never);

  if (typeof result !== 'string' || !result.startsWith('0x')) {
    throw new Error('Wallet did not return a transaction hash');
  }

  const transactionHash = result as Hex;
  options.onSubmitted?.(transactionHash);
  return waitForBnbNativeTransfer(transactionHash);
}
