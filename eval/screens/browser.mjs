import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Talks to an installed Chrome over its own protocol, so no browser package is added for this.
function findChrome() {
  const cache = join(homedir(), 'Library/Caches/ms-playwright'),
    shells = existsSync(cache)
      ? readdirSync(cache)
          .filter((name) => name.startsWith('chromium_headless_shell-'))
          .sort()
          .reverse()
          .map((name) => join(cache, name, 'chrome-headless-shell-mac-arm64/chrome-headless-shell'))
      : [];
  const found = [
    process.env.CHROME_PATH,
    ...shells,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].find((path) => path && existsSync(path));
  if (!found)
    throw new Error('Chrome을 찾지 못했어요. CHROME_PATH에 실행 파일 경로를 넣어 주세요.');
  return found;
}
async function connect(url, onEvent = () => {}) {
  const socket = new WebSocket(url),
    waiting = new Map();
  let sent = 0;
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('Chrome에 연결하지 못했어요.'));
  });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) {
      onEvent(message);
      return;
    }
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  };
  return {
    socket,
    send: (method, params = {}) =>
      new Promise((resolve, reject) => {
        waiting.set(++sent, { resolve, reject });
        socket.send(JSON.stringify({ id: sent, method, params }));
      }),
  };
}
export async function startChrome(request = globalThis.fetch) {
  const profile = mkdtempSync(join(tmpdir(), 'iruka-screens-')),
    child = spawn(
      findChrome(),
      [
        '--headless=new',
        '--remote-debugging-port=0',
        `--user-data-dir=${profile}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--hide-scrollbars',
        '--mute-audio',
        ...(process.env.CI ? ['--no-sandbox'] : []),
        'about:blank',
      ],
      { stdio: 'ignore' },
    );
  const portFile = join(profile, 'DevToolsActivePort');
  let port;
  // The first start on a fresh CI machine can take well over ten seconds. A browser that quit will not open anymore.
  for (let tries = 0; tries < 600 && !port && child.exitCode === null; tries++) {
    await wait(100);
    if (existsSync(portFile)) port = readFileSync(portFile, 'utf8').split('\n')[0];
  }
  const close = async () => {
    const gone = new Promise((resolve) => child.once('exit', resolve));
    if (child.kill()) await gone;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  if (!port) {
    await close();
    throw new Error(`Chrome이 열리지 않았어요(종료 코드 ${child.exitCode}).`);
  }
  const main = await connect(
    (await (await request(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl,
  );
  return {
    close,
    async tab({ width, height, touch }) {
      // Its own context: tabs in the same one share localStorage, so one tab's language and login would leak into another.
      const { browserContextId } = await main.send('Target.createBrowserContext'),
        { targetId } = await main.send('Target.createTarget', {
          url: 'about:blank',
          browserContextId,
        });
      const errors = [],
        { send, socket } = await connect(
          `ws://127.0.0.1:${port}/devtools/page/${targetId}`,
          ({ method, params }) => {
            // "Leave without saving?" would hold the page until somebody answers.
            if (method === 'Page.javascriptDialogOpening')
              void send('Page.handleJavaScriptDialog', { accept: true });
            if (method === 'Runtime.exceptionThrown')
              errors.push(
                params.exceptionDetails.exception?.description ?? params.exceptionDetails.text,
              );
            if (method === 'Runtime.consoleAPICalled' && params.type === 'error')
              errors.push(params.args.map((arg) => arg.value ?? arg.description).join(' '));
            if (method === 'Network.responseReceived' && params.response.status >= 400)
              errors.push(`${params.response.status} ${params.response.url}`);
          },
        );
      for (const domain of ['Runtime', 'Page', 'Network']) await send(`${domain}.enable`);
      const resize = (size) =>
        send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: touch,
          ...size,
        });
      await resize();
      // Reduced motion also stops the banners from turning while they are measured.
      await send('Emulation.setTouchEmulationEnabled', { enabled: touch });
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
      });
      const run = async (expression) => {
        const { result, exceptionDetails } = await send('Runtime.evaluate', {
          expression,
          awaitPromise: true,
          returnByValue: true,
          userGesture: true,
        });
        if (exceptionDetails)
          throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      };
      let prepared;
      return {
        errors,
        run,
        /** Another size for the open page, like a turned phone; without one, back to the size of the tab. */
        resize,
        /** `before` runs in the page ahead of its own scripts, to set what the browser remembers. */
        async open(url, before) {
          errors.length = 0;
          if (prepared)
            await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: prepared });
          prepared = (await send('Page.addScriptToEvaluateOnNewDocument', { source: before }))
            .identifier;
          await send('Page.navigate', { url });
        },
        /** Files the page will not get, as when the connection drops halfway. */
        block: (urls) => send('Network.setBlockedURLs', { urls }),
        /** A key really pressed, so the browser does its own part too. */
        async key(key) {
          const code = { Enter: 13, Escape: 27, End: 35, ArrowDown: 40 }[key];
          for (const type of ['keyDown', 'keyUp'])
            await send('Input.dispatchKeyEvent', {
              type,
              key,
              code: key,
              windowsVirtualKeyCode: code,
              ...(key === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}),
            });
          await wait(60);
        },
        /** A finger held on the middle of something, and let go. */
        async hold(selector, down) {
          const { x, y } = await run(
            `(()=>{const box=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:box.left+box.width/2,y:box.top+box.height/2}})()`,
          );
          await send('Input.dispatchMouseEvent', {
            type: down ? 'mousePressed' : 'mouseReleased',
            x,
            y,
            button: 'left',
            clickCount: 1,
          });
          await wait(260);
        },
        /** Lets things move, or keeps them still again. */
        move: (on) =>
          send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-reduced-motion', value: on ? 'no-preference' : 'reduce' }],
          }),
        async until(expression, limit = 10000) {
          for (const end = Date.now() + limit; Date.now() < end; await wait(60))
            if (await run(`!!(${expression})`).catch(() => false)) return true;
          return false;
        },
        /** What the tab shows, or with a size that part of the page, on a transparent ground. */
        async picture({ format = 'png', quality, scale = 1, ...size } = {}) {
          if (size.width)
            await send('Emulation.setDefaultBackgroundColorOverride', {
              color: { r: 0, g: 0, b: 0, a: 0 },
            });
          return Buffer.from(
            (
              await send('Page.captureScreenshot', {
                format,
                quality,
                ...(size.width
                  ? { captureBeyondViewport: true, clip: { x: 0, y: 0, ...size, scale } }
                  : {}),
              })
            ).data,
            'base64',
          );
        },
        close() {
          socket.close();
        },
      };
    },
  };
}
