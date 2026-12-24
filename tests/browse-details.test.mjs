import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup as render } from 'react-dom/server';
import { createServer } from 'vite';
import { createReaderApi } from '../src/features/discover/readerApi.ts';
import { getUsefulTags } from '../src/features/discover/buildHomeShelves.ts';
import { storyState } from '../src/shared/episodes.ts';

test('이어하기 keeps the newest chat per work and a finished story counts to the end past a skipped route', async () => {
  const vite = await createServer({
    appType: 'custom',
    cacheDir: '.context/browse-details-test-cache',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });
  try {
    const { latestPerWork } = await vite.ssrLoadModule('/src/features/chat/ChatList.tsx');
    assert.deepEqual(
      latestPerWork(
        [
          ['c3', 'a'],
          ['c2', 'b'],
          ['c1', 'a'],
        ].map(([id, workId]) => ({ chat: { id, workId } })),
      ).map((item) => item.chat.id),
      ['c3', 'c2'],
    );
    const { EpisodeProgress } = await vite.ssrLoadModule('/src/features/chat/EpisodeProgress.tsx');
    const episodes = [
      {
        id: '1',
        title: '하나',
        goal: '',
        choice: { prompt: '', options: [{ id: 'x', label: 'x', next: '3' }] },
      },
      { id: '2', title: '둘', goal: '', final: true },
      { id: '3', title: '셋', goal: '', final: true },
    ];
    const show = (steps) =>
      render(h(EpisodeProgress, { episodes, stats: [], state: storyState(episodes, steps) }));
    const done = [
      { episodes: ['1'] },
      { choice: { episodeId: '1', optionId: 'x' } },
      { episodes: ['3'] },
    ];
    assert.match(show(done), /완결.*3\/3/);
    assert.match(show([]), /1화.*하나.*1\/3/);
  } finally {
    await vite.close();
  }
});
test('simultaneous reads of the endings share one request, later reads ask again', async () => {
  let calls = 0;
  const api = createReaderApi({
    getAccessToken: async () => 't',
    fetch: async () => {
      calls++;
      return Response.json({ data: { total: 1, reached: 0, endings: [] }, requestId: 'r' });
    },
  });
  await Promise.all([api.getEndings('w'), api.getEndings('w'), api.getEndings('other')]);
  assert.equal(calls, 2);
  await api.getEndings('w');
  assert.equal(calls, 3);
});
test('a tag on nearly every work is not useful, but a small catalogue keeps its tags', () => {
  const works = (n) =>
    Array.from({ length: n }, (_, i) => ({
      id: String(i),
      tags: ['회차형', ...(i % 2 ? ['판타지'] : [])],
    }));
  assert.deepEqual(
    getUsefulTags(works(12)).map((item) => item.tag),
    ['판타지'],
  );
  assert.deepEqual(
    getUsefulTags(works(4)).map((item) => item.tag),
    ['회차형', '판타지'],
  );
});
