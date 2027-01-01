import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { makeDraft } from '../../src/features/studio/draft.ts';
import { createWorld } from '../world.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
const kinds = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
};
const choice = {
  maxContextTokens: 16000,
  maxOutputCharacters: 8000,
  reservedCredits: 3,
  actualCredits: () => 2,
};
/** The real build of the app in front of the eval world. Only the login service is replaced; `.env` files are not read. */
async function buildApp() {
  const outDir = mkdtempSync(join(tmpdir(), 'iruka-app-'));
  await build({
    root,
    envDir: outDir,
    logLevel: 'error',
    define: { 'import.meta.env.VITE_PRIVY_APP_ID': '"screens"' },
    resolve: { alias: { '@privy-io/react-auth': join(root, 'eval/screens/privy.jsx') } },
    build: { outDir: join(outDir, 'app'), emptyOutDir: true, reportCompressedSize: false },
  });
  return {
    folder: join(outDir, 'app'),
    remove: () => rmSync(outDir, { recursive: true, force: true }),
  };
}
/** Chats a reader would have: just opened, long, at a fork, finished, with one line sent, and older than the pictures; in Korean and in English. */
async function prepareChats(world, name) {
  const reader = world.reader(name),
    plays = {
      ko: {
        slug: 'moonless-palace',
        option: '전하께 모든 것을 고한다',
        line: '*그릇을 들어 냄새를 맡는다* 이 냄새, 저만 이상한가요?',
        reply:
          '*인삼 냄새 아래로 쓴 기운이 올라온다. 과일 씨 속 같은 냄새다.*\n\n@윤서@ 당신도 맡으셨군요. 이건… 약방문에 없는 거예요.\n\n*복도 끝에서 발소리가 멎는다. 문밖의 순라군이 낮게 묻는다. “안에 누구 있소?”*\n\n@윤서@ *등불을 소매로 가린다* 대답하지 마세요.\n\n```status\n장소: 내의원\n시각: 해시\n지금 의심받는 사람: 윤서, 당신\n```',
      },
      en: {
        slug: 'moonless-palace-en',
        option: 'Tell the king everything',
        line: '*I lift the bowl and smell what is left* Does this smell wrong to you?',
        reply:
          "*Under the ginseng there is something else. Bitter, like the inside of a fruit stone.*\n\n@Yunseo@ You smell it too. That's… not in the recipe, is it?\n\n*Steps stop at the end of the corridor. A night guard speaks through the door. “Is someone in there?”*\n\n@Yunseo@ *She covers the lantern with her sleeve* Don't answer.\n\n```status\nPlace: Royal infirmary\nHour: Past nine at night\nUnder suspicion: You and Yunseo\n```",
      },
    },
    out = {};
  for (const [language, { slug, option, line, reply }] of Object.entries(plays)) {
    const reach = async (finish) => {
      const chat = await reader.open(slug);
      for (const episode of ['ep-1', 'ep-2', 'ep-3'])
        await chat.say(
          line,
          `${reply}${episode === 'ep-1' ? '\n{{stat:clue+3}}' : ''}\n{{episode:${episode}}}`,
        );
      if (finish) {
        await chat.say(option, reply);
        await chat.say(line, `${reply}\n{{episode:ep-4}}`);
      }
      return chat.id;
    };
    const fresh = (await reader.open(slug)).id,
      fork = await reach(false),
      end = await reach(true),
      sent = await reader.open(slug),
      old = await reader.open(slug);
    await sent.say(line, reply);
    // A chat that began before the story had any pictures.
    await world.beganBeforeArt(old.id);
    out[language] = { work: world.workId(slug), fresh, fork, end, sent: sent.id, old: old.id };
  }
  return out;
}
/** A story the author started and never published. */
export const draftTitle = '쓰다 만 이야기';
/** `prepare` fills the site with chats: the ones the screen checks need, or others for pictures (scripts/docs/screens.mjs). */
export async function openSite(prepare = prepareChats) {
  const browserFetch = globalThis.fetch,
    [app, world] = await Promise.all([
      buildApp(),
      createWorld({
        pearls: 200,
        // A list worth opening: three to pick from and one that is not ready.
        product: {
          models: {
            deep: { ...choice, reservedCredits: 12 },
            quick: choice,
            later: choice,
          },
          modelNames: {
            eval: 'Claude Haiku',
            deep: 'Claude Opus',
            quick: 'GPT mini',
            later: 'Gemini Flash',
          },
          availableModelIds: ['eval', 'deep', 'quick'],
        },
      }),
    ]);
  // The author of the works reads them too, so the studio and the editor have something to show.
  const {
      rows: [{ privy_did }],
    } = await world.db.query(
      'SELECT u.privy_did FROM works w JOIN users u ON u.id=w.owner_id WHERE w.id=$1',
      [world.workId('moonless-palace')],
    ),
    reader = privy_did.replace('did:privy:', '');
  const chats = await prepare(world, reader);
  await world.handle(
    new Request('http://eval.local/api/studio/works', {
      method: 'POST',
      headers: { Authorization: `Bearer ${reader}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...makeDraft(), title: draftTitle }),
    }),
  );
  // Writes what those chats spent to the chain, so the ledger has rows to show.
  await world.maintain();
  await world.maintain();
  const server = http.createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url, 'http://screens.local');
      if (pathname.startsWith('/api/')) {
        const parts = [];
        for await (const part of request) parts.push(part);
        const headers = Object.fromEntries(
          Object.entries(request.headers).filter(
            ([name]) => !['host', 'connection', 'content-length'].includes(name),
          ),
        );
        const answer = await world.handle(
          new Request(`http://eval.local${request.url}`, {
            method: request.method,
            headers,
            body: parts.length ? Buffer.concat(parts) : undefined,
          }),
        );
        response.writeHead(answer.status, Object.fromEntries(answer.headers));
        // Piece by piece, so a reply has begun on the screen before it is finished.
        if (answer.body) for await (const part of answer.body) response.write(part);
        response.end();
        return;
      }
      const file = resolve(app.folder, `.${decodeURIComponent(pathname)}`),
        inside = file.startsWith(app.folder + sep) && extname(file);
      response.writeHead(200, {
        'content-type': kinds[inside ? extname(file) : '.html'] ?? 'application/octet-stream',
      });
      response.end(await readFile(inside ? file : join(app.folder, 'index.html')));
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500);
      response.end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    reader,
    chats,
    browserFetch,
    /** What the scripted model writes from now on. */
    answer: world.answer,
    async close() {
      server.closeAllConnections();
      server.close();
      await world.close();
      app.remove();
    },
  };
}
