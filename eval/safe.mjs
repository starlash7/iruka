import { spawn } from 'node:child_process';
import { readdirSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SandboxManager } from '@anthropic-ai/sandbox-runtime';

// Usage: npm run eval:safe [-- 02]
// The same cases as `npm run eval`, but the code under test cannot read this computer's keys or `.env` files, write outside
// Vite's cache, or reach the internet. Production deploys and real keys never belong in here.
const root = realpathSync(fileURLToPath(new URL('..', import.meta.url))),
  modules = realpathSync(join(root, 'node_modules'));
const secrets = readdirSync(root)
  .filter((name) => name.startsWith('.env') && name !== '.env.example')
  .map((name) => join(root, name));
const env = Object.fromEntries(
  ['PATH', 'LANG'].flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])),
);
Object.assign(env, { HOME: homedir(), TMPDIR: tmpdir() });
const quote = (text) => `'${text.replaceAll("'", `'\\''`)}'`;

async function run(args, stdio) {
  const command = await SandboxManager.wrapWithSandbox(
    [process.execPath, ...args].map(quote).join(' '),
  );
  const child = spawn(command, { shell: true, cwd: root, env, stdio });
  let output = '';
  child.stdout?.on('data', (chunk) => {
    output += chunk;
  });
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  return { code: code ?? 1, output };
}
/** Runs inside the sandbox first. A sandbox that silently does nothing is worse than none, so every door has to be found shut. */
const probe = `const fs=require('node:fs'),net=require('node:net'),open=[];
for(const [name,use] of [['홈 폴더 읽기',()=>fs.readdirSync(${JSON.stringify(homedir())})],['프로젝트에 쓰기',()=>{const file=${JSON.stringify(join(root, '.sandbox-probe'))};fs.writeFileSync(file,'');fs.rmSync(file);}],...${JSON.stringify(secrets)}.map(file=>['.env 읽기',()=>fs.closeSync(fs.openSync(file))])])try{use();open.push(name);}catch(error){if(!['EPERM','EACCES','EROFS','ENOENT'].includes(error.code))open.push(name);}
const socket=net.connect(443,'1.1.1.1');const end=()=>{socket.destroy();console.log(open.join(', ')||'closed');};
socket.setTimeout(3000,end);socket.once('connect',()=>{open.push('인터넷 연결');end();});socket.once('error',end);`;
try {
  await SandboxManager.initialize({
    network: { allowedDomains: [], deniedDomains: [], allowLocalBinding: true },
    filesystem: {
      denyRead: [homedir(), ...secrets],
      allowRead: [root, modules, dirname(dirname(realpathSync(process.execPath)))],
      allowWrite: [join(modules, '.vite'), join(modules, '.vite-temp')],
      denyWrite: [],
    },
  });
  const { output } = await run(['-e', probe], ['ignore', 'pipe', 'inherit']);
  if (output.trim() !== 'closed') {
    console.error(`샌드박스가 막지 못해 실행하지 않았어요: ${output.trim() || '확인 실패'}`);
    process.exitCode = 1;
  } else
    process.exitCode = (
      await run(
        ['--experimental-strip-types', join(root, 'eval/run.mjs'), ...process.argv.slice(2)],
        'inherit',
      )
    ).code;
} catch (error) {
  console.error(`샌드박스를 켜지 못했어요: ${error.message}`);
  process.exitCode = 1;
} finally {
  await SandboxManager.reset();
}
