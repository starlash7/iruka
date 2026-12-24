// Stands in for the login service: a signed-in reader, or nobody unless the check names one. Never part of the real build.
const out = !localStorage.getItem('signed-in'),
  getAccessToken = async () => localStorage.getItem('signed-in');
const user = out
  ? null
  : {
      id: 'did:privy:screens',
      google: {
        name: '아주긴이름을가진독자이서연',
        email: 'a-very-long-reader-address@example.com',
      },
      linkedAccounts: [],
      createdAt: new Date('2026-10-14'),
    };
const nothing = () => {},
  later = async () => {},
  privy = {
    ready: true,
    authenticated: !out,
    user,
    getAccessToken,
    logout: later,
    login: nothing,
    linkWallet: nothing,
    linkGoogle: nothing,
    connectWallet: nothing,
    exportWallet: later,
    unlinkWallet: later,
  };
const wallets = { ready: true, wallets: [] };
export { getAccessToken };
export const usePrivy = () => privy,
  useWallets = () => wallets,
  useLogin = () => ({ login: nothing }),
  useLoginWithOAuth = () => ({ initOAuth: nothing, loading: false, state: { status: 'initial' } });
export const useCreateWallet = () => ({ createWallet: later }),
  useConnectWallet = () => ({ connectWallet: nothing });
export const PrivyProvider = ({ children }) => children;
