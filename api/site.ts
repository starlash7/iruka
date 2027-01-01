// The Vercel function in front of the API. Three jobs:
// - /api/* goes to the Railway API with a shared secret and the caller's address. The API rejects requests without the
//   secret, so its public Railway URL cannot bypass rate limits.
// - /works/:id gets that work's title, description and art in its HTML. Messengers and search engines read the page
//   without running the app, so the shared index.html would describe every work the same way.
// - /sitemap.xml lists every public work.
// A function and not a Routing Middleware, because only a function stays in the region vercel.json names, next to the API.
// Middleware runs wherever the reader is, and from Seoul its requests reached the API by way of Paris.
// Keep this file free of relative imports: Vercel compiles it alone and does not rewrite `.ts` specifiers.
const site = 'https://playiruka.space';
type Work = {
  id: string;
  title: string;
  description: string;
  tagline?: string;
  coverUrl: string | null;
  bannerUrl?: string;
};

async function serve(request: Request): Promise<Response> {
  // The rewrite also accepts a trailing slash.
  const pathname = new URL(request.url).pathname.replace(/(.)\/$/, '$1');
  if (pathname === '/sitemap.xml') return sitemap(request);
  const work = /^\/works\/([^/]+)$/.exec(pathname);
  if (work) return workPage(request, work[1]);
  return proxy(request);
}

/** Headers the API trusts. Vercel's edge overwrites the address headers from the TCP connection, so a client cannot choose them. */
function proxyHeaders(request: Request, secret: string, headers = new Headers()) {
  const first = (name: string) => request.headers.get(name)?.split(',')[0]?.trim() || '';
  headers.delete('host');
  headers.set('x-iruka-proxy', secret);
  headers.set(
    'x-iruka-client-ip',
    first('x-real-ip') || first('x-vercel-forwarded-for') || first('x-forwarded-for'),
  );
  return headers;
}
async function proxy(request: Request): Promise<Response> {
  const origin = process.env.API_ORIGIN,
    secret = process.env.API_PROXY_SECRET;
  if (!origin || !secret)
    return new Response(
      JSON.stringify({
        error: { code: 'SERVICE_UNAVAILABLE', message: '서버 연결을 준비 중이에요.' },
      }),
      {
        status: 503,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      },
    );
  const url = new URL(request.url),
    hasBody = !['GET', 'HEAD'].includes(request.method);
  return fetch(origin + url.pathname + url.search, {
    method: request.method,
    headers: proxyHeaders(request, secret, new Headers(request.headers)),
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
    ...(hasBody ? { duplex: 'half' } : {}),
  } as RequestInit);
}
/** Public data only: the reader's own login never travels with these reads. Returns null when the API says "no such work". */
async function readApi<T>(request: Request, path: string, timeoutMs: number): Promise<T | null> {
  const origin = process.env.API_ORIGIN,
    secret = process.env.API_PROXY_SECRET;
  if (!origin || !secret) throw new Error('API is not configured');
  const response = await fetch(origin + path, {
    headers: proxyHeaders(request, secret),
    signal: AbortSignal.timeout(timeoutMs),
  });
  // 400 is a malformed id, which to a visitor is just a missing work.
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new Error(`API answered ${response.status}`);
  return ((await response.json()) as { data: T }).data;
}

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );
function describe(work: Work) {
  const text = (work.description || work.tagline || '').replace(/\s+/g, ' ').trim(),
    chars = [...text];
  return chars.length > 160 ? `${chars.slice(0, 159).join('')}…` : text;
}
function withWork(html: string, work: Work) {
  const url = `${site}/works/${work.id}`,
    description = describe(work),
    art = work.bannerUrl ?? work.coverUrl;
  const values: Record<string, string> = {
    'og:title': work.title,
    'og:url': url,
    'twitter:card': 'summary_large_image',
    ...(description ? { description, 'og:description': description } : {}),
    ...(art ? { 'og:image': new URL(art, site).href } : {}),
  };
  // Replacements are functions so that "$&" in an author's text stays plain text.
  return html
    .replace(
      /<title>[^<]*<\/title>/,
      () =>
        `<title>${escapeHtml(work.title)} | Iruka</title>\n    <link rel="canonical" href="${escapeHtml(url)}" />`,
    )
    .replace(
      /(<meta (?:property|name)="([^"]+)" content=")[^"]*(")/g,
      (tag, start: string, name: string, end: string) =>
        name in values ? start + escapeHtml(values[name]) + end : tag,
    );
}
async function workPage(request: Request, id: string): Promise<Response> {
  const [shell, work] = await Promise.all([
    fetch(new URL('/index.html', request.url)),
    // The page itself must open even when the API is slow or down, so a failed lookup only costs the preview.
    readApi<Work>(request, `/api/works/${id}`, 1500).catch(() => undefined),
  ]);
  const headers = new Headers(shell.headers);
  // These describe the untouched file, not the page built from it.
  for (const name of [
    'content-encoding',
    'content-length',
    'transfer-encoding',
    'etag',
    'last-modified',
    'accept-ranges',
    'age',
  ])
    headers.delete(name);
  if (work === null) headers.set('x-robots-tag', 'noindex');
  const html = await shell.text();
  return new Response(request.method === 'HEAD' ? null : work ? withWork(html, work) : html, {
    status: shell.ok && work === null ? 404 : shell.status,
    headers,
  });
}
async function sitemap(request: Request): Promise<Response> {
  const paths = ['/', '/search', '/ranking', '/ledger'],
    pageSize = 60;
  try {
    // The API pages by 60 and accepts offsets up to 10,000.
    for (let offset = 0; offset <= 10000; offset += pageSize) {
      const works = (await readApi<Work[]>(request, `/api/works?offset=${offset}`, 5000)) ?? [];
      paths.push(...works.map((work) => `/works/${work.id}`));
      if (works.length < pageSize) break;
    }
  } catch {
    // A short list would tell search engines the works are gone; an error makes them come back later.
    return new Response('Sitemap is temporarily unavailable', {
      status: 503,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'retry-after': '600',
        'cache-control': 'no-store',
      },
    });
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...new Set(paths)].map((path) => `  <url><loc>${escapeHtml(site + path)}</loc></url>`).join('\n')}\n</urlset>\n`;
  return new Response(body, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
}

export default { fetch: serve };
