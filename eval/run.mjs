import { readdir } from 'node:fs/promises';
import { createWorld } from './world.mjs';
import { hasStories, storiesFolder } from '../scripts/seed/stories.ts';
import { pathToFileURL } from 'node:url';

// Usage: npm run eval            every case
//        npm run eval -- 02      only cases whose file name contains "02"
// IRUKA_STORIES=<checkout>       reads the real manuscripts, asks what needs them, and adds the cases kept next to them
const only = process.argv[2] ?? '';
const folders = [new URL('./cases/', import.meta.url)];
if (hasStories) folders.push(pathToFileURL(`${storiesFolder}/eval/cases/`));
const files = (
  await Promise.all(
    folders.map(async (folder) =>
      (await readdir(folder)).map((name) => ({ name, url: new URL(name, folder) })),
    ),
  )
)
  .flat()
  .filter(({ name }) => name.endsWith('.mjs') && name.includes(only))
  .sort((a, b) => (a.name < b.name ? -1 : 1));
if (!files.length) {
  console.error(`"${only}"에 맞는 케이스가 없어요.`);
  process.exit(1);
}

const world = await createWorld();
let passed = 0,
  skipped = 0;
for (const { name: file, url } of files) {
  const { default: evalCase } = await import(url);
  // Questions about the author's own writing mean nothing when only the stand-ins are here.
  const waiting = hasStories ? [] : (evalCase.needsStories ?? []),
    names = Object.keys(evalCase.criteria).filter((name) => !waiting.includes(name));
  skipped += waiting.length;
  let answers = {},
    problem = null;
  try {
    answers = await evalCase.run(world);
  } catch (error) {
    problem = error;
  }
  // A criterion counts as "yes" only when it is exactly true; a missing answer is a "no".
  const failed = names.filter((name) => answers[name] !== true),
    unknown = Object.keys(answers).filter((name) => !(name in evalCase.criteria));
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
if (skipped)
  console.log(`\n건너뜀: 실제 원고가 있어야 답할 수 있는 질문 ${skipped}개 (IRUKA_STORIES)`);
console.log(`\n통과율 ${passed}/${files.length} (${Math.round((passed / files.length) * 100)}%)`);
process.exitCode = passed === files.length ? 0 : 1;
