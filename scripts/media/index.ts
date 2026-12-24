import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { recordingList } from './recordingList.ts';
// Local operator tool. Makes no network calls and costs nothing.
// Writes the lines still to be recorded to .context/recordings.csv, and lists the finished files for the screens.
const root = new URL('../../', import.meta.url);
const filesIn = async (folder: string) =>
  (await readdir(new URL(folder, root), { recursive: true }).catch(() => [] as string[])).map(
    String,
  );
const list = await recordingList(),
  known = new Set(list.map((item) => item.id)),
  files = (await filesIn('public/voices/'))
    .filter((file) => file.endsWith('.mp3'))
    .map((file) => file.slice(0, -4));
const voices = files.filter((id) => known.has(id)).sort(),
  unused = files.filter((id) => !known.has(id));
const motions = (await filesIn('public/stories/'))
  .filter((file) => file.endsWith('.mp4'))
  .map((file) => `/stories/${file}`)
  .sort();
await writeFile(
  new URL('src/features/media/storyMedia.json', root),
  `${JSON.stringify({ voices, motions })}\n`,
);
const missing = list.filter((item) => !voices.includes(item.id)),
  cell = (value: string) => `"${value.replaceAll('"', '""')}"`;
await mkdir(new URL('.context/', root), { recursive: true });
await writeFile(
  new URL('.context/recordings.csv', root),
  `\ufeff${['file,work,speaker,direction,text', ...missing.map((item) => [`${item.id}.mp3`, item.work, item.speaker, item.direction, item.text].map(cell).join(','))].join('\n')}\n`,
);
console.log(
  `음성 ${voices.length}/${list.length}줄, 영상 ${motions.length}개를 화면에 연결했어요.`,
);
if (missing.length)
  console.log(
    `남은 ${missing.length}줄(${missing.reduce((sum, item) => sum + item.text.length, 0)}자): .context/recordings.csv`,
  );
if (unused.length) console.log(`대사가 바뀌어 쓰지 않는 음성: ${unused.join(', ')}`);
