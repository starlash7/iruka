import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { getReaderToken } from '../auth/guestSession';
import { createReaderApi, type ReaderApi } from './readerApi';
export interface ReaderEnvironment {
  api: ReaderApi;
  href: (path: string) => string;
  navigate: (path: string) => void;
}
const Context = createContext<ReaderEnvironment | null>(null);
const api = createReaderApi({
  getAccessToken: async () => (import.meta.env.VITE_PRIVY_APP_ID?.trim() ? getReaderToken() : null),
});
const production: ReaderEnvironment = {
  api,
  href: (path) => path,
  navigate: (path) => {
    window.location.assign(path);
  },
};
export function ReaderProvider({
  children,
  api,
  href = (path: string) => path,
  navigate = (path: string) => window.location.assign(href(path)),
}: {
  children: ReactNode;
  api: ReaderApi;
  href?: (path: string) => string;
  navigate?: (path: string) => void;
}) {
  const value = useMemo(() => ({ api, href, navigate }), [api, href, navigate]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useReader() {
  return useContext(Context) ?? production;
}
