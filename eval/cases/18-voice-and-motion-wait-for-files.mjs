import { storiesRoot } from '../../scripts/seed/stories.ts';
import { readFile, stat } from 'node:fs/promises';
const root = new URL('../../', import.meta.url);
const size = (url) =>
  stat(new URL(`public${url}`, root)).then(
    (file) => file.size,
    () => Infinity,
  );
export default {
  title: '음성과 움직이는 표지는 파일이 있을 때만 나온다',
  input:
    '「막차는 던전행」을 열고, 음성 파일이 없을 때·모두 있을 때·하나 빠졌을 때·대사가 바뀌었을 때를 비교한다.',
  expected:
    '첫 장면을 순서대로 읽을 수 있을 때만 듣기가 나온다. 없는 파일을 가리키지 않고, 작가의 비공개 결말은 녹음 목록에 들어가지 않는다.',
  criteria: {
    hiddenWithoutFiles: '음성이나 영상 파일이 없으면 아무것도 나오지 않는가?',
    readsInOrder: '파일이 모두 있으면 지문과 대사를 순서대로, 기호 없이 읽는가?',
    neverHalf: '한 줄이라도 빠지거나 대사가 바뀌면 듣기를 숨기는가?',
    filesReal: '화면이 쓰는 목록의 파일이 모두 실제로 있고 가벼운가?',
    secretsStay: '녹음 목록에 비공개 결말과 회차 지침이 없는가?',
  },
  async run(world) {
    const { motionFor, voiceLines, voiceUrl } =
      await import('../../src/features/media/storyMedia.ts');
    const { recordingList } = await import('../../scripts/media/recordingList.ts');
    const manifest = JSON.parse(
      await readFile(new URL('src/features/media/storyMedia.json', root), 'utf8'),
    );
    const chat = await world.reader('case-18').open('last-train-dungeon'),
      opening = (await chat.view()).messages[0].content;
    const list = await recordingList(),
      mine = list.filter((item) => item.work === 'last-train-dungeon'),
      ids = mine.map((item) => item.id);
    const lines = voiceLines(opening, ids),
      work = JSON.parse(
        await readFile(new URL('last-train-dungeon/work.json', storiesRoot), 'utf8'),
      ),
      texts = list.map((item) => item.text).join('\n');
    const sizes = await Promise.all([
      ...manifest.voices.map(async (id) => (await size(voiceUrl(id))) <= 600_000),
      ...manifest.motions.map(async (url) => (await size(url)) <= 3_000_000),
    ]);
    return {
      hiddenWithoutFiles:
        voiceLines(opening, []) === null &&
        motionFor('/stories/last-train-dungeon/banner.jpg', []) === null &&
        motionFor('/stories/last-train-dungeon/banner.jpg', [
          '/stories/last-train-dungeon/banner.mp4',
        ]) === '/stories/last-train-dungeon/banner.mp4',
      readsInOrder:
        lines?.map((line) => line.speaker ?? '해설').join() ===
          '해설,세하,해설,안내방송,해설,세하' &&
        lines.every((line) => !/[*@]/.test(line.text)) &&
        lines[1].text.startsWith('깼어?'),
      neverHalf:
        voiceLines(opening, ids.slice(1)) === null &&
        voiceLines(opening.replace('깼어?', '일어났어?'), ids) === null,
      filesReal: sizes.every(Boolean),
      secretsStay:
        work.privateConfig.endings.every((ending) => !texts.includes(ending.text.slice(0, 30))) &&
        work.privateConfig.episodeGuides.every(
          (guide) => !texts.includes(guide.direction.slice(0, 30)),
        ),
    };
  },
};
