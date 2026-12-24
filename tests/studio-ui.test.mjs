import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { makeDraft } from '../src/features/studio/draft.ts';
test('editor renders valid partial character settings and escapes preview content', async () => {
  const vite = await createServer({
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });
  try {
    const { EditorFields } = await vite.ssrLoadModule('/src/features/studio/EditorFields.tsx');
    const { Preview } = await vite.ssrLoadModule('/src/features/studio/Preview.tsx');
    const draft = makeDraft();
    draft.publicSnapshot.characters = [{ id: 'person', name: '기록원', imageUrl: null }];
    assert.match(
      renderToStaticMarkup(createElement(EditorFields, { tab: 'characters', draft, change() {} })),
      /기록원/,
    );
    draft.publicSnapshot.openings = [
      {
        id: 'start',
        title: '시작',
        prologue: '<script>alert(1)</script>{{img:MISSING}}',
        firstMessage: '',
        suggestedReplies: [],
      },
    ];
    draft.privateConfig.systemPrompt = 'PRIVATE_SECRET';
    const html = renderToStaticMarkup(createElement(Preview, { draft, assets: [] }));
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /미등록/);
    assert.doesNotMatch(html, /PRIVATE_SECRET|<script>/);
  } finally {
    await vite.close();
  }
});
test('the overview table totals conversations and names the episode where most stopped', async () => {
  const vite = await createServer({
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });
  try {
    const { InsightsTable } = await vite.ssrLoadModule('/src/features/studio/InsightsOverview.tsx');
    const html = renderToStaticMarkup(
      createElement(InsightsTable, {
        rows: [
          { id: 'a', title: '첫 작품', started: 5, talked: 4, finished: 1, stops: [1, 2] },
          { id: 'b', title: '둘째 작품', started: 0, talked: 0, finished: 0, stops: [] },
        ],
      }),
    );
    assert.match(html, /시작 5 · 결말 1/);
    assert.match(html, /회차 1개 본 뒤 \(2\)/);
    assert.doesNotMatch(html, /둘째 작품/);
    assert.match(
      renderToStaticMarkup(
        createElement(InsightsTable, {
          rows: [{ id: 'b', title: '둘째 작품', started: 0, talked: 0, finished: 0, stops: [] }],
        }),
      ),
      /아직 시작된 대화가 없어요/,
    );
  } finally {
    await vite.close();
  }
});
