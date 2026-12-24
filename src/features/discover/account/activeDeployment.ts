import { defineChain } from 'viem';
import { getBnbRpcUrl, bnbTestnet } from '../../../bnbChain.ts';

const rpcUrl = getBnbRpcUrl((import.meta.env ?? {}).VITE_BNB_RPC_URL);
export const activeChain = defineChain({ ...bnbTestnet, rpcUrls: { default: { http: [rpcUrl] } } });
export const faucetUrl = 'https://www.bnbchain.org/en/testnet-faucet';

export function getTransferStorageKey(walletAddress: string) {
  return `iruka:bnb-transfer:${activeChain.id}:${walletAddress.toLowerCase()}`;
}
