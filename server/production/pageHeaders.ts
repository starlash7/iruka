import { readFile } from 'node:fs/promises';
/** Page security headers have one source: the catch-all entry in vercel.json. */
export async function loadPageHeaders(
  path = new URL('../../vercel.json', import.meta.url),
): Promise<Record<string, string>> {
  const config = JSON.parse(await readFile(path, 'utf8')) as {
    headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const entry = config.headers?.find((item) => item.source === '/(.*)');
  if (!entry) throw new Error('vercel.json has no page header entry');
  return Object.fromEntries(entry.headers.map(({ key, value }) => [key.toLowerCase(), value]));
}
