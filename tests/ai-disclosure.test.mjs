import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { isAiGenerated } from '../src/features/chat/aiDisclosure.ts';

test('only model replies are marked AI-generated; the author-written opening is not', () => {
  assert.equal(isAiGenerated({ role: 'assistant', parentMessageId: 'user-1' }), true);
  assert.equal(isAiGenerated({ role: 'assistant', parentMessageId: null }), false);
  assert.equal(isAiGenerated({ role: 'user', parentMessageId: 'a' }), false);
});

test('rendered chat marks model replies and the streaming preview, not the opening or the reader', async () => {
  const server = await createServer({
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });
  try {
    const { MessageList } = await server.ssrLoadModule('/src/features/chat/MessageList.tsx');
    const message = (id, role, parentMessageId, content) => ({
      id,
      chatId: 'c',
      parentMessageId,
      role,
      content,
      createdAt: '2026-11-12T00:00:00Z',
    });
    const messages = [
      message('open', 'assistant', null, '작가의 첫 장면'),
      message('u', 'user', 'open', '안녕'),
      message('a', 'assistant', 'u', '모델 답변'),
    ];
    const html = renderToStaticMarkup(
      createElement(MessageList, {
        messages,
        activeId: 'a',
        busy: true,
        preview: { text: '생성 중', images: [], status: '', ending: null },
        onAction() {},
        onSelect() {},
      }),
    );
    const marked = [...html.matchAll(/<article[^>]*>/g)].map(([tag]) => ({
      id: /data-message-id="([^"]*)"/.exec(tag)?.[1] ?? 'preview',
      ai: tag.includes('data-ai-generated="true"'),
    }));
    assert.deepEqual(marked, [
      { id: 'open', ai: false },
      { id: 'u', ai: false },
      { id: 'a', ai: true },
      { id: 'preview', ai: true },
    ]);
  } finally {
    await server.close();
  }
});
