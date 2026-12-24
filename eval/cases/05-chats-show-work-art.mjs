import { access } from 'node:fs/promises';
const exists = (url) =>
  access(new URL(`../../public${url}`, import.meta.url)).then(
    () => true,
    () => false,
  );
export default {
  title: '대화 목록과 대화 화면에 작품 그림이 나온다',
  input: '「막차는 던전행」과 「달 없는 궁」으로 대화를 시작하고 내 대화 목록과 대화 화면을 연다.',
  expected: '두 대화 모두 자기 작품의 표지와 배너 주소를 받고, 그 파일이 실제로 있다.',
  criteria: {
    listShowsCover: '목록의 표지 주소가 각 작품의 표지 주소와 같은가?',
    roomShowsArt: '대화 화면의 표지와 배너 주소가 각 작품의 것과 같은가?',
    filesExist: '그 표지와 배너 파일이 public/에 모두 있는가?',
  },
  async run(world) {
    const { api, open } = world.reader('case-05'),
      rows = [];
    for (const slug of ['last-train-dungeon', 'moonless-palace']) {
      const chat = await open(slug),
        work = await api.getWork(world.workId(slug));
      rows.push({ work, view: await chat.view(), id: chat.id });
    }
    const list = await api.listChats();
    return {
      listShowsCover: rows.every(
        ({ work, id }) =>
          !!work.coverUrl && list.find((item) => item.chat.id === id)?.coverUrl === work.coverUrl,
      ),
      roomShowsArt: rows.every(
        ({ work, view }) =>
          !!work.bannerUrl && view.coverUrl === work.coverUrl && view.bannerUrl === work.bannerUrl,
      ),
      filesExist: (
        await Promise.all(
          rows.flatMap(({ work }) => [exists(work.coverUrl), exists(work.bannerUrl)]),
        )
      ).every(Boolean),
    };
  },
};
