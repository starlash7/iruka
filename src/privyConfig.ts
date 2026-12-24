import type { PrivyClientConfig } from '@privy-io/react-auth';
import { bnbTestnet } from './bnbChain';

export const privyConfig: PrivyClientConfig = {
  loginMethods: ['google', 'wallet'],
  appearance: {
    accentColor: '#F8C9DA',
    theme: 'light',
    logo: '/brand/iruka-logo-pink.webp',
    walletChainType: 'ethereum-only',
    walletList: [
      'detected_ethereum_wallets',
      'binance',
      'metamask',
      'okx_wallet',
      'wallet_connect',
    ],
  },
  // Wallets can only be switched to a chain listed here.
  supportedChains: [bnbTestnet],
  defaultChain: bnbTestnet,
  embeddedWallets: {
    ethereum: { createOnLogin: 'off' },
    solana: { createOnLogin: 'off' },
  },
};
