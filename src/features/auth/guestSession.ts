import { getAccessToken } from '@privy-io/react-auth';
import { ApiClientError, createApiClient } from '../../shared/apiClient';

/** Trial reading without a login: the server's signed pass lives in this browser until a login claims its conversations. */
const key = 'iruka.guest';
export type GuestTrial =
  { state: 'active' } | { state: 'offer'; turns: number } | { state: 'none' };
export function readGuest(): string | null {
  try {
    const token = window.localStorage.getItem(key);
    return token?.startsWith('guest.') ? token : null;
  } catch {
    return null;
  }
}
function forgetGuest() {
  try {
    window.localStorage.removeItem(key);
  } catch {}
}
/** The login wins; the pass is used only while nobody is signed in. */
export async function getReaderToken() {
  return (await getAccessToken()) ?? readGuest();
}

const open = createApiClient({ getAccessToken: async () => null }),
  guest = createApiClient({ getAccessToken: async () => readGuest() }),
  member = createApiClient({ getAccessToken });
export async function loadGuestTrial(): Promise<GuestTrial> {
  if (readGuest()) {
    try {
      await guest.request('/api/me/credits');
      return { state: 'active' };
    } catch (error) {
      if (!(error instanceof ApiClientError) || error.status !== 401) return { state: 'active' };
      forgetGuest();
    }
  }
  try {
    const { available, turns } = (
      await open.request<{ available: boolean; turns: number }>('/api/guest')
    ).data;
    return available ? { state: 'offer', turns } : { state: 'none' };
  } catch {
    return { state: 'none' };
  }
}
export async function startGuestTrial() {
  const { token } = (await open.request<{ token: string }>('/api/guest', { method: 'POST' })).data;
  window.localStorage.setItem(key, token);
}
let claiming: Promise<Array<{ from: string; to: string }>> | null = null;
/** Moves the trial's conversations into the signed-in account. Several parts of a page ask at once; one request serves all.
 * A network failure keeps the pass, so the next page load tries again. */
export function claimGuestTrial() {
  return (claiming ??= (async () => {
    const token = readGuest();
    if (!token) return [];
    try {
      const { chats } = (
        await member.request<{ chats: Array<{ from: string; to: string }> }>('/api/guest/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })
      ).data;
      forgetGuest();
      return chats;
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 404) forgetGuest();
      return [];
    }
  })());
}
