import type { EIP1193Provider } from '@privy-io/react-auth';
export type BnbWallet = {
  address: string;
  getEthereumProvider: () => Promise<EIP1193Provider>;
  switchChain: (chainId: number) => Promise<void>;
};
