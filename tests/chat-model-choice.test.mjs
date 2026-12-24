import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickModel, readChatModel, saveChatModel } from '../src/features/chat/chatModel.ts';
const models = [
  { id: 'off', name: '꺼짐', credits: 1, available: false },
  { id: 'quick', name: '빠른 응답', credits: 1, available: true },
  { id: 'long', name: '긴 응답', credits: 3, available: true },
];
const memory = () => {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    map,
  };
};

test('picked model is the preferred available one, else the first available, else none', () => {
  assert.equal(pickModel(models, 'long')?.id, 'long');
  assert.equal(pickModel(models, '')?.id, 'quick');
  assert.equal(pickModel(models, 'off')?.id, 'quick', 'an unavailable stored choice falls back');
  assert.equal(pickModel(models, 'removed')?.id, 'quick');
  assert.equal(pickModel([models[0]], 'off'), undefined);
  assert.equal(pickModel(undefined, 'long'), undefined);
});

test('model choice is remembered per conversation and storage failures are harmless', () => {
  const storage = memory();
  assert.equal(saveChatModel(storage, 'chat-a', 'long'), true);
  saveChatModel(storage, 'chat-b', 'quick');
  assert.equal(readChatModel(storage, 'chat-a'), 'long');
  assert.equal(readChatModel(storage, 'chat-b'), 'quick');
  assert.equal(readChatModel(storage, 'chat-c'), '');
  storage.map.set([...storage.map.keys()][0], 'x'.repeat(51));
  assert.equal(readChatModel(storage, 'chat-a'), '');
  const broken = {
    getItem() {
      throw Error('blocked');
    },
    setItem() {
      throw Error('blocked');
    },
  };
  assert.equal(readChatModel(broken, 'chat-a'), '');
  assert.equal(saveChatModel(broken, 'chat-a', 'long'), false);
});
