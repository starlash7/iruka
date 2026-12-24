import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readProductionConfig } from '../server/production/config.ts';
import { createStaticSite } from '../server/production/staticSite.ts';
import { loadPageHeaders } from '../server/production/pageHeaders.ts';
import { createProductionApp } from '../server/production/app.ts';
import { openDatabase } from '../server/db/index.ts';
import { startServer } from '../server/startServer.ts';

const valid = {
  DATABASE_URL: 'postgres://user:SECRET_PASSWORD@db.example/iruka',
  PRIVY_APP_ID: 'app-id',
  PRIVY_VERIFICATION_KEY: '-----BEGIN PUBLIC KEY-----\\nSECRET_KEY\\n-----END PUBLIC KEY-----',
  APP_ORIGINS: 'https://playiruka.space,https://www.playiruka.space',
  IMAGE_DIRECTORY: '/data/images',
};

test('production config lists missing settings by name only and rejects local-only switches', () => {
  assert.throws(
    () => readProductionConfig({}),
    (error) =>
      [
        'DATABASE_URL',
        'PRIVY_APP_ID',
        'PRIVY_VERIFICATION_KEY',
        'APP_ORIGINS',
        'IMAGE_DIRECTORY',
      ].every((name) => error.message.includes(name)),
  );
  const config = readProductionConfig(valid);
  assert.deepEqual(
    {
      port: config.port,
      host: config.host,
      staticDirectory: config.staticDirectory,
      runMaintenance: config.runMaintenance,
      origins: config.allowedOrigins,
    },
    {
      port: 8080,
      host: '0.0.0.0',
      staticDirectory: 'dist',
      runMaintenance: true,
      origins: ['https://playiruka.space', 'https://www.playiruka.space'],
    },
  );
  assert.equal(
    readProductionConfig({ ...valid, PORT: '3000', RUN_MAINTENANCE: '0' }).runMaintenance,
    false,
  );
  for (const patch of [
    { APP_ORIGINS: 'http://playiruka.space' },
    { APP_ORIGINS: 'https://*.playiruka.space' },
    { APP_ORIGINS: 'https://a.space/path' },
    { PORT: '0' },
    { PORT: 'abc' },
    { RUN_MAINTENANCE: 'yes' },
    { TRUSTED_PROXY_HOPS: '-1' },
    { API_PROXY_SECRET: 'short' },
    { TRUSTED_PROXY_HOPS: 'x' },
    { LOCAL_TEST_CHAT: '1' },
    { LOCAL_LIVE_MODEL: '1' },
  ])
    assert.throws(
      () => readProductionConfig({ ...valid, ...patch }),
      (error) => !error.message.includes('SECRET'),
      JSON.stringify(patch),
    );
  assert.equal(config.trustedProxyHops, 0);
  assert.equal(config.proxySecret, undefined);
  assert.equal(
    readProductionConfig({ ...valid, API_PROXY_SECRET: 's'.repeat(32) }).proxySecret,
    's'.repeat(32),
  );
  assert.equal(readProductionConfig({ ...valid, TRUSTED_PROXY_HOPS: '1' }).trustedProxyHops, 1);
  assert.deepEqual(
    readProductionConfig({ ...valid, APP_ORIGINS: 'http://localhost:8080' }).allowedOrigins,
    ['http://localhost:8080'],
  );
});

test('page headers come from vercel.json and override the API sandbox policy', async () => {
  const headers = await loadPageHeaders();
  assert.match(headers['content-security-policy'], /default-src 'self'/);
  assert.equal(headers['x-frame-options'], 'DENY');
});

test('static site serves the built app with SPA fallback, cache rules and no path escape', async () => {
  const root = await mkdtemp(join(tmpdir(), 'iruka-static-'));
  try {
    await mkdir(join(root, 'assets'));
    await writeFile(join(root, 'index.html'), '<!doctype html><title>Iruka</title>');
    await writeFile(join(root, 'assets', 'app-abc.js'), 'console.log(1)');
    await writeFile(join(root, 'robots.txt'), 'User-agent: *');
    const site = createStaticSite({
      root,
      headers: { 'content-security-policy': "default-src 'self'", 'x-frame-options': 'DENY' },
    });
    const get = (path, method = 'GET') => site(new Request(`http://local${path}`, { method }));
    for (const path of ['/', '/works/abc', '/search?endings=1']) {
      const response = await get(path);
      assert.equal(response.status, 200, path);
      assert.match(await response.text(), /<title>Iruka/);
      assert.equal(response.headers.get('content-security-policy'), "default-src 'self'");
      assert.equal(response.headers.get('cache-control'), 'no-cache');
      assert.match(response.headers.get('content-type'), /text\/html/);
    }
    const asset = await get('/assets/app-abc.js');
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type'), /javascript/);
    assert.match(asset.headers.get('cache-control'), /immutable/);
    assert.equal((await get('/robots.txt')).status, 200);
    // Dot segments are normalized by URL parsing, so requests stay inside root: a missing file is 404, an extensionless path is the app shell.
    for (const path of ['/assets/missing.js', '/..%2fpackage.json', '/assets/../../package.json'])
      assert.equal((await get(path)).status, 404, path);
    assert.match(await (await get('/%2e%2e/%2e%2e/etc/passwd')).text(), /<title>Iruka/);
    assert.equal((await get('/', 'HEAD')).status, 200);
    assert.equal(await get('/', 'POST'), null);
    assert.equal(await get('/api/works'), null, 'API paths are never served as files');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('production app serves API and pages from one server without a model, and closes cleanly', async () => {
  const root = await mkdtemp(join(tmpdir(), 'iruka-prod-'));
  try {
    await writeFile(join(root, 'index.html'), '<!doctype html><title>Iruka</title>');
    const config = readProductionConfig({
      ...valid,
      STATIC_DIRECTORY: root,
      IMAGE_DIRECTORY: join(root, 'images'),
      APP_ORIGINS: 'http://localhost:1',
    });
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const app = await createProductionApp(config, {
      openDatabase: () => openDatabase(),
      migrate: true,
    }).finally(() => {
      process.env.NODE_ENV = previous;
    });
    const server = startServer({
      handler: app.handler,
      allowedOrigins: config.allowedOrigins,
      port: 0,
      host: '127.0.0.1',
      close: app.close,
      label: 'test',
      handleSignals: false,
    });
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const works = await fetch(`${base}/api/works`);
      assert.equal(works.status, 200);
      assert.deepEqual((await works.json()).data, []);
      assert.equal(
        works.headers.get('content-security-policy'),
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; sandbox",
      );
      const page = await fetch(`${base}/works/x`);
      assert.equal(page.status, 200);
      assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
      const models = await (await fetch(`${base}/api/models`)).json();
      assert.ok(
        models.data.every((model) => !model.available),
        'no production model is configured yet',
      );
      assert.equal((await fetch(`${base}/api/me`)).status, 401);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await app.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
