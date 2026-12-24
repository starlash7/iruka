import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, collect } from './chat-fixture.mjs';
import { createMemoryService } from '../server/chat/memory.ts';
import { runSummaryJobs } from '../server/chat/summarize.ts';
import { createChatService } from '../server/chat/index.ts';
import { createConversationService } from '../server/chat/conversations.ts';
import { TestModelService } from '../server/core/testAdapters.ts';
import { createProduct } from '../server/product/index.ts';
const notes = (...texts) =>
  JSON.stringify(texts.map((text) => ({ kind: 'fact', about: 'Sol', text, updates: null })));
const model = (text) => new TestModelService([text], { inputTokens: 1, outputTokens: 1 });
test('product maintenance recovers leases without implicitly running model summary jobs', async () => {
  const f = await fixture();
  try {
    const service = createChatService({ ...f, model: model('answer') }, f.options);
    const leaf = (await collect(service.streamTurn(f.input()))).at(-1).messageId;
    await createMemoryService(f.db, f.safety).enqueueSummary(f.user.id, f.chat.id, leaf);
    let calls = 0;
    const options = {
      db: f.db,
      verifyToken: async () => ({ privyDid: 'did:privy:test' }),
      safety: f.safety,
      model: {
        async *stream() {
          calls++;
          yield { type: 'delta', text: notes('safe summary') };
          yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
        },
      },
    };
    await createProduct(options).maintain();
    assert.equal(calls, 0);
    assert.equal((await f.db.query('SELECT state FROM chat_summary_jobs')).rows[0].state, 'queued');
    await createProduct({ ...options, runSummaries: true }).maintain();
    assert.equal(calls, 1);
    assert.equal((await f.db.query('SELECT state FROM chat_summary_jobs')).rows[0].state, 'done');
  } finally {
    await f.db.close();
  }
});
test('pinned notes enforce ownership, safety and update/delete', async () => {
  const f = await fixture();
  try {
    const memory = createMemoryService(f.db, f.safety);
    const note = await memory.savePinned(f.user.id, f.chat.id, 'Likes tea');
    assert.equal((await memory.listMemories(f.user.id, f.chat.id))[0].content, 'Likes tea');
    await assert.rejects(memory.savePinned(f.other.id, f.chat.id, 'bad'), { code: 'NOT_FOUND' });
    await assert.rejects(memory.savePinned(f.user.id, f.chat.id, 'UNSAFE'), { code: 'FORBIDDEN' });
    await memory.updateMemory(f.user.id, f.chat.id, note.id, 'Likes coffee');
    assert.equal((await memory.listMemories(f.user.id, f.chat.id))[0].content, 'Likes coffee');
    await memory.deleteMemory(f.user.id, f.chat.id, note.id);
    assert.equal((await memory.listMemories(f.user.id, f.chat.id)).length, 0);
  } finally {
    await f.db.close();
  }
});
test('summary worker is durable, deduplicated and never recalls sibling memory', async () => {
  const f = await fixture();
  try {
    const service = createChatService({ ...f, model: model('first branch') }, f.options),
      conv = createConversationService(f.db, f.safety),
      memory = createMemoryService(f.db, f.safety);
    const first = await collect(service.streamTurn(f.input()));
    const leaf = first.at(-1).messageId;
    await memory.enqueueSummary(f.user.id, f.chat.id, leaf);
    await memory.enqueueSummary(f.user.id, f.chat.id, leaf);
    assert.equal(
      await runSummaryJobs({ db: f.db, model: model(notes('SUMMARY_BRANCH_A')), safety: f.safety }),
      1,
    );
    assert.equal(
      await runSummaryJobs({ db: f.db, model: model('should not run'), safety: f.safety }),
      0,
    );
    assert.equal((await memory.listMemories(f.user.id, f.chat.id)).length, 1);
    const userId = (await conv.getChat(f.user.id, f.chat.id)).messages[0].id;
    await collect(service.streamTurn(f.input('regen', 'hello', userId)));
    assert.equal((await memory.listMemories(f.user.id, f.chat.id)).length, 0);
    let prompt;
    const next = createChatService(
      {
        ...f,
        model: {
          async *stream({ messages }) {
            prompt = messages;
            yield { type: 'delta', text: 'next' };
            yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
          },
        },
      },
      f.options,
    );
    await collect(
      next.streamTurn(
        f.input('next', 'next', (await conv.getChat(f.user.id, f.chat.id)).chat.activeMessageId),
      ),
    );
    assert.ok(!JSON.stringify(prompt).includes('SUMMARY_BRANCH_A'));
    await conv.selectMessage(f.user.id, f.chat.id, leaf);
    assert.equal((await memory.listMemories(f.user.id, f.chat.id)).length, 1);
  } finally {
    await f.db.close();
  }
});
test('failed summary can retry, deleted path is never summarized', async () => {
  const f = await fixture();
  try {
    const service = createChatService({ ...f, model: model('answer') }, f.options),
      memory = createMemoryService(f.db, f.safety),
      conv = createConversationService(f.db, f.safety);
    const leaf = (await collect(service.streamTurn(f.input()))).at(-1).messageId;
    await memory.enqueueSummary(f.user.id, f.chat.id, leaf);
    await runSummaryJobs({ db: f.db, model: model(notes('UNSAFE')), safety: f.safety });
    assert.equal((await memory.listMemories(f.user.id, f.chat.id)).length, 0);
    await runSummaryJobs({ db: f.db, model: model(notes('safe summary')), safety: f.safety });
    assert.equal((await memory.listMemories(f.user.id, f.chat.id)).length, 1);
    await conv.deleteMessage(f.user.id, f.chat.id, leaf);
    assert.equal((await memory.listMemories(f.user.id, f.chat.id)).length, 0);
  } finally {
    await f.db.close();
  }
});
test('pinned memories remain included even after ten newer branch summaries', async () => {
  const f = await fixture();
  try {
    const memory = createMemoryService(f.db, f.safety);
    await memory.savePinned(f.user.id, f.chat.id, 'PINNED_IMPORTANT_FACT');
    const service = createChatService({ ...f, model: model('answer') }, f.options);
    let parent = null;
    for (let i = 0; i < 10; i++) {
      const events = await collect(service.streamTurn(f.input('turn' + i, 'hello', parent)));
      parent = events.at(-1).messageId;
      await f.db.query(
        "INSERT INTO chat_memories(chat_id,kind,anchor_id,content,created_at) VALUES($1,'summary',$2,'summary',now()+interval '1 hour')",
        [f.chat.id, parent],
      );
    }
    assert.ok((await memory.listMemories(f.user.id, f.chat.id)).some((m) => m.kind === 'pinned'));
    let prompt;
    const next = createChatService(
      {
        ...f,
        model: {
          async *stream({ messages }) {
            prompt = messages;
            yield { type: 'delta', text: 'ok' };
            yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
          },
        },
      },
      f.options,
    );
    await collect(next.streamTurn(f.input('next', 'hello', parent)));
    assert.ok(JSON.stringify(prompt).includes('PINNED_IMPORTANT_FACT'));
  } finally {
    await f.db.close();
  }
});
test('an old long chat is recorded piece by piece, and free message edits cannot ask for a model call', async () => {
  const f = await fixture();
  try {
    const memory = createMemoryService(f.db, f.safety),
      conv = createConversationService(f.db, f.safety);
    let parent = null;
    for (let i = 0; i < 20; i++) {
      const user = (
        await f.db.query(
          "INSERT INTO messages(chat_id,parent_id,role,content) VALUES($1,$2,'user',$3) RETURNING id",
          [f.chat.id, parent, `line ${i}`],
        )
      ).rows[0].id;
      parent = (
        await f.db.query(
          "INSERT INTO messages(chat_id,parent_id,role,content) VALUES($1,$2,'assistant',$3) RETURNING id",
          [f.chat.id, user, 'x'.repeat(7000)],
        )
      ).rows[0].id;
    }
    await memory.listMemories(f.user.id, f.chat.id);
    await conv.selectMessage(f.user.id, f.chat.id, parent);
    const asked = [],
      reader = {
        async *stream({ messages }) {
          asked.push(JSON.parse(messages[1].content).scenes);
          yield { type: 'delta', text: notes(`note ${asked.length}`) };
          yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
        },
      };
    const service = createChatService({ ...f, model: model('next') }, f.options);
    for (let i = 0; i < 3; i++) {
      parent = (await collect(service.streamTurn(f.input(`more${i}`, `more ${i}`, parent)))).at(
        -1,
      ).messageId;
      assert.equal(await runSummaryJobs({ db: f.db, model: reader, safety: f.safety }), 1);
    }
    const read = asked
      .flat()
      .map((scene) => scene.reader)
      .filter(Boolean);
    assert.deepEqual(read, [
      ...Array.from({ length: 20 }, (_, i) => `line ${i}`),
      'more 0',
      'more 1',
    ]);
    assert.deepEqual(
      (await memory.listMemories(f.user.id, f.chat.id)).map((item) => item.content),
      ['note 1', 'note 2', 'note 3'],
    );
    const edited = await conv.editMessage(
      f.user.id,
      f.chat.id,
      (await conv.getChat(f.user.id, f.chat.id)).messages.at(-2).id,
      'edited',
    );
    await assert.rejects(memory.enqueueSummary(f.user.id, f.chat.id, edited.chat.activeMessageId), {
      code: 'INVALID_REQUEST',
    });
  } finally {
    await f.db.close();
  }
});
test('a reader changes notes only in their own chat, and a deleted note does not bring back the one it replaced', async () => {
  const f = await fixture();
  try {
    const memory = createMemoryService(f.db, f.safety),
      service = createChatService({ ...f, model: model('answer') }, f.options);
    const record = async (anchor, values) => {
      await memory.enqueueSummary(f.user.id, f.chat.id, anchor);
      await runSummaryJobs({ db: f.db, model: model(JSON.stringify(values)), safety: f.safety });
    };
    const first = (await collect(service.streamTurn(f.input('a')))).at(-1).messageId;
    await record(first, [{ kind: 'promise', about: 'Sol', text: 'Sol will wait', updates: null }]);
    const second = (await collect(service.streamTurn(f.input('b', 'hello', first)))).at(
      -1,
    ).messageId;
    await record(second, [{ kind: 'promise', about: 'Sol', text: 'Sol waited', updates: 1 }]);
    const [note, ...rest] = await memory.listMemories(f.user.id, f.chat.id);
    assert.equal(note.content, 'Sol waited');
    assert.equal(rest.length, 0);
    await assert.rejects(memory.updateMemory(f.other.id, f.chat.id, note.id, 'x'), {
      code: 'NOT_FOUND',
    });
    await assert.rejects(memory.updateMemory(f.user.id, f.chat.id, note.id, 'x'.repeat(201)), {
      code: 'INVALID_REQUEST',
    });
    await assert.rejects(memory.updateMemory(f.user.id, f.chat.id, note.id, 'UNSAFE'), {
      code: 'FORBIDDEN',
    });
    await memory.deleteMemory(f.user.id, f.chat.id, note.id);
    assert.equal((await memory.listMemories(f.user.id, f.chat.id)).length, 0);
    assert.ok(
      !JSON.stringify((await f.db.query('SELECT content FROM chat_memories')).rows).includes(
        'Sol waited',
      ),
    );
    await assert.rejects(memory.deleteMemory(f.user.id, f.chat.id, note.id), { code: 'NOT_FOUND' });
  } finally {
    await f.db.close();
  }
});
