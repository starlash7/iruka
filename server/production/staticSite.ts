import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.mp4': 'video/mp4',
  '.m4a': 'audio/mp4',
  '.xml': 'application/xml',
};
/** Serves the built app. Returns null for requests it does not own (API paths, non-GET methods). Paths without an
 * extension fall back to index.html; missing files with an extension are 404. Hashed /assets are cached forever. */
export function createStaticSite({
  root,
  headers,
}: {
  root: string;
  headers: Readonly<Record<string, string>>;
}) {
  const base = resolve(root);
  const respond = async (file: string, status: number, method: string) => {
    const body = method === 'HEAD' ? null : await readFile(file);
    const cache = file.startsWith(resolve(base, 'assets') + sep)
      ? 'public, max-age=31536000, immutable'
      : 'no-cache';
    return new Response(body, {
      status,
      headers: {
        ...headers,
        'content-type': contentTypes[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': cache,
      },
    });
  };
  const isFile = async (file: string) => {
    try {
      return (await stat(file)).isFile();
    } catch {
      return false;
    }
  };
  return async (request: Request): Promise<Response | null> => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return null;
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) return null;
    let decoded: string;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return new Response('Not found', { status: 404, headers });
    }
    const file = resolve(base, `.${decoded}`);
    if (file !== base && !file.startsWith(base + sep))
      return new Response('Not found', { status: 404, headers });
    if (file !== base && (await isFile(file))) return respond(file, 200, request.method);
    if (extname(decoded) || decoded.includes('..'))
      return new Response('Not found', { status: 404, headers });
    return respond(resolve(base, 'index.html'), 200, request.method);
  };
}
