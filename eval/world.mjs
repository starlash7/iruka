import { openDatabase } from '../server/db/index.ts';
import { migrateProductDatabase } from '../server/product/migrate.ts';
import { createProduct } from '../server/product/index.ts';
import { createReaderApi } from '../src/features/discover/readerApi.ts';
import { importSeedWorks } from '../scripts/seed/importWorks.ts';
import { createFakeChain } from './fakeChain.mjs';
import { attachSeedArtwork } from '../scripts/seed/attachArtwork.ts';

export const startingPearls = 30;

/**
 * The real API, database, seed works and browser client. Only three things are replaced:
 * the paid model answers from a script (unless eval/live passes a real `model`), the login token is taken at face value, and the chain is eval/fakeChain.mjs.
 */
/** `product` adds to what the server is started with. */
export async function createWorld({
  pearls = startingPearls,
  model: realModel,
  style,
  product: extra = {},
} = {}) {
  const db = await openDatabase();
  await migrateProductDatabase(db);
  const works = await importSeedWorks(db);
  await attachSeedArtwork(db);
  const chain = createFakeChain();
  let reply = () => '';
  const model = realModel ?? {
    async *stream(input) {
      const text = await reply(input);
      yield { type: 'delta', text };
      yield { type: 'usage', inputTokens: 10, outputTokens: 10 };
    },
  };
  const product = createProduct({
    db,
    model,
    verifyToken: async (token) => ({ privyDid: `did:privy:${token}` }),
    safety: { check: async () => true },
    models: {
      eval: {
        maxContextTokens: 16000,
        maxOutputCharacters: 8000,
        reservedCredits: 3,
        actualCredits: () => 2,
        ...(style ? { style } : {}),
        ...(realModel ? { maxContextTokens: 32000 } : {}),
      },
      ...extra.models,
    },
    modelNames: extra.modelNames,
    availableModelIds: extra.availableModelIds,
    testGrant: { amount: pearls, key: 'eval' },
    runSummaries: true,
    guest: { secret: 'eval-only-secret', dailyLimit: 5 },
    chain: { client: chain, checkpointIntervalMs: 0, creatorShareBps: 5000, settleDelayMs: 0 },
  });
  globalThis.fetch = async (input, init) =>
    product.handler(new Request(new URL(String(input), 'http://eval.local'), init));

  /** Any API call as a signed-in user, for screens that do not go through the reader client. */
  const call = async (name, path, body) => {
    const response = await product.handler(
      new Request(`http://eval.local${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { authorization: `Bearer ${name}`, 'content-type': 'application/json' },
        body: body && JSON.stringify(body),
      }),
    );
    return { status: response.status, data: (await response.json()).data };
  };

  return {
    db,
    works,
    chain,
    call,
    handle: (request) => product.handler(request),
    maintain: () => product.maintain(),
    /** What the scripted model writes from now on, for cases that call the API themselves. */
    answer: (next) => void (reply = next),
    /** Runs the background work once. `answer` writes the story memory; returns the requests it was asked with. */
    async remember(answer) {
      const asked = [];
      reply = (input) => {
        asked.push(JSON.stringify(input.messages));
        return answer(input);
      };
      await product.maintain();
      return asked;
    },
    /** Makes a chat look as if it began on the story's first version, before it had pictures. The database forbids this, so its guard is off for this one line. */
    async beganBeforeArt(chatId) {
      await db.query('SET session_replication_role = replica');
      try {
        await db.query(
          'UPDATE chats c SET work_version_id=(SELECT id FROM work_versions WHERE work_id=c.work_id ORDER BY version LIMIT 1) WHERE id=$1',
          [chatId],
        );
      } finally {
        await db.query('SET session_replication_role = origin');
      }
    },
    workId: (slug) => works.find((work) => work.slug === slug).id,
    /**
     * Publishes a work with other private settings while `run` opens its chats, then puts the author's back.
     * A chat stays on the version it began with. For cases about the engine, which should not depend on what an author wrote.
     */
    async withPrivate(slug, change, run) {
      const workId = works.find((work) => work.slug === slug).id;
      const {
        rows: [{ private_config: original }],
      } = await db.query(
        'SELECT private_config FROM work_versions WHERE work_id=$1 ORDER BY version DESC LIMIT 1',
        [workId],
      );
      const publish = (config) =>
        db.query(
          `INSERT INTO work_versions(work_id,version,public_snapshot,private_config,published_at)
   SELECT work_id,version+1,public_snapshot,$2::jsonb,now() FROM work_versions WHERE work_id=$1 ORDER BY version DESC LIMIT 1`,
          [workId, JSON.stringify(config)],
        );
      await publish({ ...original, ...change(original) });
      try {
        return await run();
      } finally {
        await publish(original);
      }
    },
    close: () => db.close(),
    /** A signed-in reader. Each case uses its own name so cases do not share chats or pearls. */
    reader(name) {
      const api = createReaderApi({ getAccessToken: async () => name });
      return {
        api,
        async open(slug) {
          const workId = works.find((work) => work.slug === slug).id,
            detail = await api.getWork(workId);
          const chat = await api.startChat({
            workId,
            openingId: detail.snapshot.openings[0].id,
            personaId: null,
            model: 'eval',
          });
          let sent = 0;
          return {
            id: chat.id,
            view: () => api.getChat(chat.id),
            /** Presses 추천 답변. `answer` sees the model request and writes the JSON array back. */
            suggest(answer) {
              reply = answer;
              return api.suggestReplies(chat.id);
            },
            /** Sends one message the way the chat screen does. `answer` is what the model writes back, `seen` hears each event as it arrives. */
            async say(
              content,
              answer,
              { key = `${chat.id}:${++sent}`, parentMessageId, seen } = {},
            ) {
              reply = typeof answer === 'function' ? answer : () => answer;
              const parent = parentMessageId ?? (await api.getChat(chat.id)).chat.activeMessageId,
                events = [];
              for await (const event of api.streamTurn(
                chat.id,
                { content, parentMessageId: parent, model: 'eval' },
                { idempotencyKey: key },
              )) {
                seen?.(event);
                events.push(event);
              }
              return events;
            },
          };
        },
      };
    },
  };
}
export const types = (events, type) => events.filter((event) => event.type === type);
export const completed = (events) =>
  events.at(-1)?.type === 'done' && events.at(-1).status === 'completed';
