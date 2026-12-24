import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Iruka theme carries the design.md palette and shapes', async () => {
  const { irukaTheme } = await import('../src/themes/iruka/iruka.js');
  const expected = {
    '--color-background-body': '#FCFAFB',
    '--color-background-surface': '#FFFFFF',
    '--color-background-muted': '#FFF8FB',
    '--color-accent': '#F8C9DA',
    '--color-accent-muted': '#FFF0F5',
    '--color-on-accent': '#18181B',
    '--color-text-accent': '#684652',
    '--color-text-primary': '#18181B',
    '--color-text-secondary': '#716A76',
    '--color-text-disabled': '#978D99',
    '--color-border': '#EEE7EB',
    '--color-info-muted': '#FFF0F5',
    '--color-on-info-muted': '#684652',
    '--color-success': '#12B76A',
    '--color-warning': '#F79009',
    '--color-error': '#F04438',
    '--radius-element': '18px',
    '--radius-container': '22px',
    '--size-element-md': '44px',
  };
  for (const [token, value] of Object.entries(expected))
    assert.equal(irukaTheme.tokens[token], value, token);
  assert.match(irukaTheme.tokens['--font-family-body'], /^Pretendard, Inter/);
});

test('global element rules stay out of Astryx-themed regions', async () => {
  const css = await read('src/styles.css');
  const guard = ':where(:not([data-astryx-theme] *))';
  const bare = css
    .split('\n')
    .filter(
      (line) =>
        /^\s*(a|button|h[1-3]|p|dl|dt|dd|input|\[role="alert"\])[\s,:{]/.test(line) &&
        !line.includes(guard),
    );
  assert.deepEqual(bare, []);
  assert.ok(css.split(guard).length - 1 >= 14);
});

test('migrated 404 and login screens render inside one theme boundary; others stay outside', async () => {
  const server = await createServer({
    appType: 'custom',
    define: { 'import.meta.env.VITE_PRIVY_APP_ID': JSON.stringify('') },
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });
  const previous = globalThis.window;
  try {
    const { default: App } = await server.ssrLoadModule('/src/App.tsx');
    globalThis.window = { location: { pathname: '/missing' } };
    const missing = renderToStaticMarkup(createElement(App));
    assert.match(missing, /data-astryx-theme="iruka"/);
    assert.match(missing, /<h1\b[^>]*>페이지를 찾을 수 없어요<\/h1>/);
    assert.match(missing, /<a\b[^>]*href="\/"[^>]*>.*홈으로/);
    globalThis.window = { location: { pathname: '/login' } };
    const login = renderToStaticMarkup(createElement(App));
    assert.equal((login.match(/data-astryx-theme=/g) ?? []).length, 1);
    assert.match(login, /<h1\b[^>]*>로그인<\/h1>/);
    assert.match(login, /Google로 계속하기/);
    assert.match(login, /지갑으로 계속하기/);
    globalThis.window = { location: { pathname: '/studio' } };
    assert.doesNotMatch(renderToStaticMarkup(createElement(App)), /data-astryx-theme/);
  } finally {
    globalThis.window = previous;
    await server.close();
  }
});
