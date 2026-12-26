import { readdir, readFile, stat } from 'node:fs/promises';
import { openChatRoom } from '../chatRoom.mjs';

const root = new URL('../../', import.meta.url);
// The six works on the home banner when the songs were chosen (2026-12-26). The banner follows what is published, so a new work there needs a song of its own.
const chosen = [
  'gumiho-boarding',
  'gyeongseong-detective',
  'last-train-dungeon',
  'moonless-palace',
  'regressor-swordmaster',
  'villainess-tea',
];
export default {
  title: '배경 음악은 배너에 걸린 작품에만 있고, 독자가 켤 때만 나온다',
  input:
    '배너에 걸린 여섯 작품과 나머지 작품을 모두 훑고, 음악이 있는 작품과 없는 작품의 대화를 연다.',
  expected:
    '배너 작품과 그 영어판에만 음악 버튼이 있다. 곡은 모두 누구나 쓸 수 있게 공개된(CC0) 것이고 출처가 적혀 있다. 화면을 열기만 해서는 소리도 내려받기도 시작하지 않는다.',
  criteria: {
    bannerWorksOnly: '음악이 있는 작품이 정해 둔 배너 여섯 작품과 정확히 같은가?',
    englishSharesIt: '영어판은 같은 이야기의 같은 곡을 쓰는가?',
    filesAreLight: '곡 파일이 모두 있고, 쓰지 않는 파일이 없고, 하나에 2MB를 넘지 않는가?',
    freeToUse: '모든 곡에 만든 사람, 출처, CC0 표시가 있고 권리 문서에도 적혀 있는가?',
    waitsForTheReader: '배너 작품의 대화에만 끈 상태의 버튼이 있고, 저절로 나오는 소리가 없는가?',
  },
  async run(world) {
    const { storyMusic } = await import('../../src/features/media/storyMusic.ts');
    const tracks = JSON.parse(
        await readFile(new URL('src/features/media/storyMusic.json', root), 'utf8'),
      ),
      reader = world.reader('case-48'),
      works = [];
    for (const { id } of world.works) works.push(await reader.api.getWork(id));
    const names = Object.keys(tracks),
      files = await readdir(new URL('public/bgm/', root)).catch(() => []),
      license = await readFile(new URL('CONTENT-LICENSE.md', root), 'utf8');
    const light = await Promise.all(
      names.map(async (name) => {
        const file = await stat(new URL(`public/bgm/${name}.m4a`, root)).catch(() => null);
        return !!file && file.size > 50_000 && file.size <= 2_000_000;
      }),
    );
    const room = async (slug) => {
        const opened = await openChatRoom(await (await reader.open(slug)).view());
        try {
          return opened.draw();
        } finally {
          await opened.close();
        }
      },
      withMusic = await room('moonless-palace'),
      silent = world.works.find((work) => !names.includes(work.slug.replace(/-en$/, ''))).slug,
      without = await room(silent);
    return {
      bannerWorksOnly:
        [...names].sort().join() === chosen.join() &&
        works.every(
          (work) =>
            !!storyMusic(work.coverUrl) ===
            names.includes((work.coverUrl ?? '').split('/')[2]?.replace(/-en$/, '')),
        ),
      englishSharesIt:
        storyMusic('/stories/moonless-palace-en/cover.jpg')?.url === '/bgm/moonless-palace.m4a' &&
        storyMusic('/stories/moonless-palace/cover.jpg')?.url === '/bgm/moonless-palace.m4a',
      filesAreLight:
        light.every(Boolean) &&
        files.filter((file) => file.endsWith('.m4a')).length === names.length,
      freeToUse: Object.values(tracks).every(
        (track) =>
          track.title &&
          track.author &&
          track.license === 'CC0 1.0' &&
          track.source.startsWith('https://opengameart.org/content/') &&
          license.includes(track.source),
      ),
      waitsForTheReader:
        /<button[^>]*music-button[^>]*aria-pressed="false"|<button[^>]*aria-pressed="false"[^>]*music-button/.test(
          withMusic,
        ) &&
        !without.includes('music-button') &&
        !/<audio|autoplay|\.m4a/i.test(withMusic + without),
    };
  },
};
