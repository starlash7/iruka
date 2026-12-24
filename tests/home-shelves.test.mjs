import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHomeShelves } from '../src/features/discover/buildHomeShelves.ts';
const work = (id, { tags = [], endingCount = 0 } = {}) => ({
  id,
  mode: 'story',
  title: id,
  description: '',
  coverUrl: null,
  tags,
  publishedVersionId: 'v',
  createdAt: '2026-11-01T00:00:00Z',
  endingCount,
});

test('shelves follow the A+B order and drop shelves without real works', () => {
  const works = [
    work('n1', { tags: ['로맨스'], endingCount: 2 }),
    work('n2', { tags: ['로맨스'] }),
    work('n3', { tags: ['로맨스', '판타지'], endingCount: 1 }),
    work('n4', { tags: ['판타지'] }),
  ];
  const shelves = buildHomeShelves({
    works,
    only: [work('o1', { tags: ['Iruka ONLY'], endingCount: 3 })],
    ranking: [work('n2'), work('n3'), work('n1')],
  });
  assert.deepEqual(
    shelves.map((shelf) => shelf.id),
    ['only', 'ranking', 'new', 'tag:로맨스'],
  );
  assert.equal(shelves.find((shelf) => shelf.id === 'tag:로맨스').tag, '로맨스');
  assert.ok(!shelves.some((shelf) => shelf.id === 'tag:판타지'), 'tags need at least three works');
  assert.ok(
    !shelves.some((shelf) => shelf.id === 'tag:Iruka ONLY'),
    'the official tag is its own shelf',
  );
  assert.ok(
    !buildHomeShelves({ works, only: [], ranking: works.slice(0, 2) }).some(
      (shelf) => shelf.id === 'ranking',
    ),
    'a ranking needs at least three works',
  );
  assert.deepEqual(buildHomeShelves({ works: [], only: [], ranking: [] }), []);
});

test('shelves stay bounded and never repeat a work within a shelf', () => {
  const many = Array.from({ length: 40 }, (_, index) =>
    work(`w${index}`, { tags: [`t${index % 5}`], endingCount: index % 2 }),
  );
  const shelves = buildHomeShelves({ works: [...many, many[0]], only: [], ranking: [] });
  for (const shelf of shelves) {
    assert.ok(shelf.works.length <= 20, shelf.id);
    assert.equal(new Set(shelf.works.map((item) => item.id)).size, shelf.works.length, shelf.id);
  }
  assert.equal(shelves.filter((shelf) => shelf.id.startsWith('tag:')).length, 3);
});
