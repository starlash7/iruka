import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStoryLine } from '../src/features/media/storyLine.ts';
import { visibleLine, findMessages } from '../src/features/chat/reading.ts';

test('story lines support @name@ and **name** dialogue, *narration* and plain text', () => {
  assert.deepEqual(parseStoryLine('@체리@ 번호부터 볼래?'), {
    kind: 'dialogue',
    speaker: '체리',
    text: '번호부터 볼래?',
  });
  assert.deepEqual(parseStoryLine('**체리** 『내 말부터 믿지 마.』'), {
    kind: 'dialogue',
    speaker: '체리',
    text: '『내 말부터 믿지 마.』',
  });
  assert.deepEqual(parseStoryLine('*위잉—. 접수기가 종이를 밀어낸다.*'), {
    kind: 'narration',
    text: '위잉—. 접수기가 종이를 밀어낸다.',
  });
  assert.deepEqual(parseStoryLine('[당신의 차례] 고르세요.'), {
    kind: 'plain',
    text: '[당신의 차례] 고르세요.',
  });
  assert.deepEqual(parseStoryLine('**강조만 있는 줄**'), {
    kind: 'narration',
    text: '강조만 있는 줄',
  });
  assert.deepEqual(parseStoryLine(''), { kind: 'plain', text: '' });
  assert.equal(
    parseStoryLine(`**${'가'.repeat(51)}** 대사`).kind,
    'plain',
    'speaker names are short',
  );
});

test('message search sees text without markup for both dialogue styles', () => {
  assert.equal(visibleLine('**체리** 『확인해.』'), '체리 『확인해.』');
  assert.equal(visibleLine('@체리@ 확인해.'), '체리 확인해.');
  assert.deepEqual(
    findMessages(
      [
        { id: 'a', content: '**체리** 『번호』' },
        { id: 'b', content: '*창밖*' },
      ],
      '체리 『번호',
    ),
    ['a'],
  );
});
