import { readdir } from 'node:fs/promises';
import { createWorld } from './world.mjs';

// Usage: npm run eval            every case
//        npm run eval -- 02      only cases whose file name contains "02"
const only = process.argv[2] ?? '';
const files = (await readdir(new URL('./cases/', import.meta.url)))
  .filter((file) => file.endsWith('.mjs') && file.includes(only))
  .sort();
if (!files.length) {
  console.error(`"${only}"에 맞는 케이스가 없어요.`);
  process.exit(1);
}

const world = await createWorld();
let passed = 0;
for (const file of files) {
  const { default: evalCase } = await import(new URL(`./cases/${file}`, import.meta.url));
  const names = Object.keys(evalCase.criteria);
  let answers = {},
    problem = null;
  try {
    answers = await evalCase.run(world);
  } catch (error) {
    problem = error;
  }
  // A criterion counts as "yes" only when it is exactly true; a missing answer is a "no".
  const failed = names.filter((name) => answers[name] !== true),
    unknown = Object.keys(answers).filter((name) => !names.includes(name));
  const ok = names.length > 0 && !problem && !failed.length && !unknown.length;
  if (ok) passed++;
  console.log(`${ok ? '통과' : '실패'}  ${file.replace('.mjs', '')}  ${evalCase.title}`);
  if (!ok) {
    console.log(`      입력: ${evalCase.input}\n      기대: ${evalCase.expected}`);
    if (problem) console.log(`      오류: ${problem.stack}`);
    for (const name of failed) console.log(`      아니오: ${evalCase.criteria[name]}`);
    for (const name of unknown) console.log(`      판정 기준에 없는 답: ${name}`);
  }
}
await world.close();
console.log(`\n통과율 ${passed}/${files.length} (${Math.round((passed / files.length) * 100)}%)`);
process.exitCode = passed === files.length ? 0 : 1;
