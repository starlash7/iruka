import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
test('reader renders accessible search and escaped narrative without private or HTML execution', async () => {
  const server = await createServer({
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });
  try {
    const { Narrative } = await server.ssrLoadModule('/src/features/chat/MessageList.tsx');
    const output = renderToStaticMarkup(
      createElement(Narrative, { content: '@서하@ <script>alert(1)</script>\n*풍경*' }),
    );
    assert.match(output, /&lt;script&gt;/);
    assert.doesNotMatch(output, /<script>/);
    assert.match(output, /chat-prose"><p>풍경</);
    const { SearchForm } = await server.ssrLoadModule('/src/features/discover/SearchPage.tsx');
    const form = renderToStaticMarkup(createElement(SearchForm));
    assert.match(form, /role="search"/);
    assert.match(form, /<label/);
    assert.match(form, /type="submit"/);
  } finally {
    await server.close();
  }
});
test('profile menu uses stable original avatar, escapes identity and leaves wallet and network to account settings', async () => {
  const server = await createServer({
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });
  try {
    const { ReaderProfileMenu } = await server.ssrLoadModule(
      '/src/features/discover/ReaderAccountMenu.tsx',
    );
    const props = { identity: 'did:privy:test', name: '<script>bad</script>', onLogout() {} };
    const html = renderToStaticMarkup(createElement(ReaderProfileMenu, props));
    assert.match(html, /profile-idol-sprite|reader-profile-avatar-/);
    assert.doesNotMatch(html, /지갑|Sepolia|테스트넷/);
    assert.match(html, /aria-expanded="false"/);
    assert.doesNotMatch(html, /<script>/);
    const again = renderToStaticMarkup(createElement(ReaderProfileMenu, props));
    assert.equal(
      html.match(/reader-profile-avatar-\d/)[0],
      again.match(/reader-profile-avatar-\d/)[0],
    );
  } finally {
    await server.close();
  }
});
test('ending card shows the closing passage as escaped text and stays valid without one', async () => {
  const server = await createServer({
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });
  try {
    const { EndingCard } = await server.ssrLoadModule('/src/features/chat/EndingCard.tsx');
    const { ReaderProvider } = await server.ssrLoadModule(
      '/src/features/discover/ReaderProvider.tsx',
    );
    const render = (text) =>
      renderToStaticMarkup(
        createElement(
          ReaderProvider,
          { api: {}, basePath: '' },
          createElement(EndingCard, { workId: 'w', title: '첫눈 오는 밤', text }),
        ),
      );
    assert.match(
      render('첫 줄\n<b>둘째</b>'),
      /<p class="chat-ending-text">첫 줄\n&lt;b&gt;둘째&lt;\/b&gt;<\/p>/,
    );
    assert.doesNotMatch(render(undefined), /chat-ending-text/);
  } finally {
    await server.close();
  }
});
