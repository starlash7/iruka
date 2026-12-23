export type AccountCopy = {
  addFunds: string;
  address: string;
  amount: string;
  back: string;
  balance: string;
  balanceError: string;
  chain: string;
  close: string;
  comingSoon: string;
  connectExchange: string;
  connectWallet: string;
  copied: string;
  copyAddress: string;
  destination: string;
  done: string;
  enterAmount: string;
  enterRecipient: string;
  ethereum: string;
  faucet: string;
  fromConnectedWallet: string;
  bnbTestnet: string;
  loadingBalance: string;
  networkFee: string;
  receiveChain: string;
  receiveToken: string;
  retry: string;
  shownInWallet: string;
  nativeSymbol: string;
  token: string;
  transfer: string;
  transferComplete: string;
  transferCrypto: string;
  transferFailed: string;
  transferring: string;
  upbit: string;
  viewTransaction: string;
  wallet: string;
  withdraw: string;
  youWillReceive: string;
};

export type AccountBalance =
  | { status: "loading" }
  | { label: string; status: "ready" }
  | { status: "error" };

