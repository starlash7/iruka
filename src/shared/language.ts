import type { english } from './english.ts';

/** Every phrase the screens show. The Korean text is the key, so the build fails when one has no English. */
export type Korean = keyof typeof english;
export type Language = 'ko' | 'en';
type Values = Record<string, string | number | null | undefined>;
const storageKey = 'iruka-language';
let current: Language = 'ko',
  phrases: Record<string, string> = {},
  fromServer: Record<string, string> = {};

export const language = () => current;
/** For dates and numbers. */
export const locale = () => (current === 'en' ? 'en-US' : 'ko-KR');

/** {name} is replaced by its value; {name|day|days} picks a word by it. */
function fill(text: string, values: Values) {
  return text.replace(
    /\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g,
    (whole, name: string, one?: string, many?: string) =>
      !(name in values)
        ? whole
        : one === undefined
          ? String(values[name] ?? '')
          : String(values[name]) === '1'
            ? one
            : many!,
  );
}
export function t(korean: Korean, values: Values = {}) {
  return fill(current === 'en' ? (phrases[korean] ?? korean) : korean, values);
}

/** The API answers in Korean. Known sentences are shown in English; `fallback` covers one we have not met yet. */
export function fromApi(message: string, fallback = message): string {
  if (current === 'ko' || !/[가-힣]/.test(message)) return message;
  if (fromServer[message]) return fromServer[message];
  for (const [korean, text] of Object.entries(fromServer)) {
    if (!korean.includes('{')) continue;
    const names: string[] = [],
      pattern = korean
        .split(/\{(\w+)\}/)
        .map((part, index) =>
          index % 2
            ? (names.push(part), '([\\s\\S]+?)')
            : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        )
        .join('');
    const found = new RegExp(`^${pattern}$`).exec(message);
    if (found)
      return fill(
        text,
        Object.fromEntries(names.map((name, index) => [name, fromApi(found[index + 1])])),
      );
  }
  return fallback;
}

/** Genre tags are data and stay Korean in links and searches; only their label changes. */
export const tagLabel = (tag: string) => (current === 'en' ? (fromServer[`#${tag}`] ?? tag) : tag);

/** What the reader picked, else the browser's language. Crawlers report English, but the search listing is for the Korean site. */
export function pickLanguage({
  chosen,
  browser,
  agent = '',
}: {
  chosen?: string | null;
  browser: readonly string[];
  agent?: string;
}): Language {
  if (chosen === 'ko' || chosen === 'en') return chosen;
  return /bot|crawl|spider/i.test(agent) ||
    !browser.length ||
    browser.some((item) => /^ko\b/i.test(item))
    ? 'ko'
    : 'en';
}
export async function setLanguage(next: Language) {
  if (next === 'en')
    [{ english: phrases }, { englishFromServer: fromServer }] = await Promise.all([
      import('./english.ts'),
      import('./englishFromServer.ts'),
    ]);
  current = next;
}
/** Runs before the screens load, because some of them read their labels once. `?lang=en` lets a link choose. */
export async function loadLanguage() {
  const url = new URL(window.location.href),
    asked = url.searchParams.get('lang');
  let chosen = asked === 'ko' || asked === 'en' ? asked : null;
  try {
    if (chosen) localStorage.setItem(storageKey, chosen);
    else chosen = localStorage.getItem(storageKey) as Language | null;
  } catch {
    /* Private mode: the browser's language still works. */
  }
  if (asked !== null) {
    url.searchParams.delete('lang');
    window.history.replaceState(window.history.state, '', url);
  }
  await setLanguage(
    pickLanguage({
      chosen,
      browser: navigator.languages ?? [navigator.language],
      agent: navigator.userAgent,
    }),
  );
  document.documentElement.lang = current;
}
/** Reloads so that every label, date and dialog changes at once. */
export function switchLanguage(next: Language) {
  const url = new URL(window.location.href);
  url.searchParams.set('lang', next);
  window.location.assign(url);
}
