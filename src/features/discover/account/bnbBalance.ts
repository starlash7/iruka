import {
  createPublicClient,
  formatEther,
  http,
  isAddress,
  type Address
} from "viem";
import { activeChain as bnbTestnet } from "./activeDeployment.ts";

export type BnbBalanceReader = {
  getBalance: (parameters: { address: Address }) => Promise<bigint>;
};

const publicClient = createPublicClient({
  chain: bnbTestnet,
  transport: http(bnbTestnet.rpcUrls.default.http[0])
});

const defaultBalanceReader: BnbBalanceReader = {
  getBalance: ({ address }) => publicClient.getBalance({ address })
};

export function formatBnbNativeBalance(balance: bigint) {
  if (balance === 0n) return `0 ${bnbTestnet.nativeCurrency.symbol}`;
  if (balance < 100_000_000_000_000n) return `<0.0001 ${bnbTestnet.nativeCurrency.symbol}`;

  const [whole, fraction = ""] = formatEther(balance).split(".");
  return `${whole}.${fraction.padEnd(4, "0").slice(0, 4)} ${bnbTestnet.nativeCurrency.symbol}`;
}

export function getBnbNativeBalance(
  address: string,
  reader: BnbBalanceReader = defaultBalanceReader
) {
  if (!isAddress(address)) {
    return Promise.reject(new TypeError("A valid EVM address is required"));
  }

  return reader.getBalance({ address });
}
