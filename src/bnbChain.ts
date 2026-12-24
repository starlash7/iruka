import { defineChain } from 'viem';

const BNB_PUBLIC_RPC_URL = 'https://bsc-testnet-rpc.publicnode.com';

type BnbEnvironment = ImportMeta & {
  env?: {
    VITE_BNB_RPC_URL?: string;
  };
};

export function getBnbRpcUrl(value?: string) {
  if (!value) return BNB_PUBLIC_RPC_URL;

  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.toString().replace(/\/$/, '')
      : BNB_PUBLIC_RPC_URL;
  } catch {
    return BNB_PUBLIC_RPC_URL;
  }
}

/** Test network only: real money needs a legal and security review first. */
export const bnbTestnet = defineChain({
  id: 97,
  name: 'BNB Smart Chain Testnet',
  nativeCurrency: {
    decimals: 18,
    name: 'Test BNB',
    symbol: 'tBNB',
  },
  rpcUrls: {
    default: {
      http: [getBnbRpcUrl((import.meta as BnbEnvironment).env?.VITE_BNB_RPC_URL)],
    },
  },
  blockExplorers: {
    default: {
      name: 'BscScan Testnet',
      url: 'https://testnet.bscscan.com',
    },
  },
  testnet: true,
});
