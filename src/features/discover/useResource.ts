import { t } from '../../shared/language.ts';
import { useEffect, useState } from 'react';
/** Last good response per key, so a reload paints the previous list at once and refreshes quietly (stale-while-revalidate). */
const readCache = <T>(key?: string): T | null => {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(`iruka:cache:${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};
/** What an older version of the site stored may not fit the screens of this one. */
export const forgetCache = () => {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith('iruka:cache:')) localStorage.removeItem(key);
  } catch {
    /* storage blocked: nothing was kept */
  }
};
const writeCache = (key: string | undefined, data: unknown) => {
  if (!key) return;
  try {
    localStorage.setItem(`iruka:cache:${key}`, JSON.stringify(data));
  } catch {
    /* storage full or blocked: cache is optional */
  }
};
export function useResource<T>(
  load: () => Promise<T>,
  deps: readonly unknown[],
  cacheKey?: string,
) {
  const [state, setState] = useState<{ data: T | null; error: Error | null; loading: boolean }>(
    () => {
      const cached = readCache<T>(cacheKey);
      return { data: cached, error: null, loading: cached === null };
    },
  );
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const cached = readCache<T>(cacheKey);
    setState({ data: cached, error: null, loading: cached === null });
    load().then(
      (data) => {
        if (active) {
          writeCache(cacheKey, data);
          setState({ data, error: null, loading: false });
        }
      },
      (error) => {
        if (active)
          setState((previous) =>
            previous.data !== null
              ? { ...previous, loading: false }
              : {
                  data: null,
                  error: error instanceof Error ? error : new Error(t('불러오지 못했어요.')),
                  loading: false,
                },
          );
      },
    );
    return () => {
      active = false;
    };
  }, [...deps, revision]);
  return { ...state, reload: () => setRevision((value) => value + 1) };
}
