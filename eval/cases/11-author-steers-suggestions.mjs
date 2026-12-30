import { readFile } from 'node:fs/promises';
import { storiesRoot } from '../../scripts/seed/stories.ts';
const featured = ['moonless-palace', 'villainess-tea', 'last-train-dungeon'];
const manuscript = async (slug) =>
  JSON.parse(await readFile(new URL(`${slug}/work.json`, storiesRoot), 'utf8'));
export default {
  title: '추천 답변이 작가가 정한 방향을 따른다',
  input:
    '「달 없는 궁」 1화, 2화, 3화 끝 갈림길에서 추천 답변을 누른다. 회차를 뺀 「달빛 고양이 카페」와 방향을 비운 작품에서도 누른다.',
  expected:
    '모델은 지금 회차의 방향 3개만 순서대로 받는다. 회차 없는 작품은 작품 방향 3개를 받는다. 갈림길과 방향이 없는 작품에서는 기존 방식으로 만든다. 방향 원문은 독자 화면 데이터에 없다.',
  criteria: {
    featuredWritten: '먼저 보여줄 세 작품의 모든 회차에 서로 다른 방향이 3개씩 있는가?',
    currentEpisodeInOrder: '1화 요청에 1화 방향 3개가 순서대로 들어 있는가?',
    followsProgress: '2화로 넘어간 뒤에는 2화 방향 3개가 들어 있고 1화 방향은 없는가?',
    laterEpisodesHidden: '1화 요청에 다른 회차의 방향이 0개인가?',
    noneAtFork: '갈림길에서 고르기 전 요청에 방향이 0개인가?',
    workWithoutEpisodes: '회차 없는 작품의 요청에 작품 방향 3개가 순서대로 들어 있는가?',
    worksWithoutDirections: '방향이 없는 작품에서도 추천 답변 3개가 나오는가?',
    directionsStayPrivate: '작품 상세와 대화 화면 데이터에 방향 원문이 0개인가?',
  },
  async run(world) {
    const works = await Promise.all(featured.map(manuscript)),
      guides = works[0].privateConfig.episodeGuides;
    const ideas = (id) => guides.find((guide) => guide.episodeId === id)?.suggestions ?? [],
      all = works.flatMap((work) =>
        work.privateConfig.episodeGuides.flatMap((guide) => guide.suggestions ?? []),
      );
    const reader = world.reader('case-11'),
      chat = await reader.open(featured[0]);
    const ask = async (target) => {
      let sent = '';
      const items = await target.suggest((input) => {
        sent = input.messages.map((message) => message.content).join('\n');
        return '["하나","*둘*","셋"]';
      });
      return { sent, items };
    };
    const has = (text, list) =>
        list.length === 3 &&
        list.every(
          (idea, i) =>
            text.includes(idea) && (i === 0 || text.indexOf(idea) > text.indexOf(list[i - 1])),
        ),
      none = (text, list) => list.every((idea) => !text.includes(idea));
    await chat.say('장부를 본다', '윤서가 고개를 든다.');
    const first = await ask(chat);
    await chat.say('함께 찾자고 한다', '두 사람이 일어선다.\n{{episode:ep-1}}');
    const second = await ask(chat);
    await chat.say('냄새를 맡는다', '쓴 냄새가 난다.\n{{episode:ep-2}}');
    await chat.say('초희를 달랜다', '초희가 고개를 숙인다.\n{{episode:ep-3}}');
    const fork = await ask(chat);
    // A work whose author left the directions empty; the version is added before the chat pins it.
    await world.db.query(
      `INSERT INTO work_versions(work_id,version,public_snapshot,private_config,published_at)
   SELECT work_id,version+1,public_snapshot,private_config-'episodeGuides',now() FROM work_versions WHERE work_id=$1 ORDER BY version DESC LIMIT 1`,
      [world.workId('zombie-apartment')],
    );
    const plain = await world.reader('case-11-plain').open('zombie-apartment');
    await plain.say('버틴다', '밤이 지난다.');
    const free = await ask(plain);
    // Seeds all have episodes now; authors can still publish without them, so take them out of one work.
    const whole = ['창밖을 보며 말을 고른다', '미오에게 메뉴를 묻는다', '노아의 옆자리에 앉는다'];
    await world.db.query(
      `INSERT INTO work_versions(work_id,version,public_snapshot,private_config,published_at)
   SELECT work_id,version+1,public_snapshot-'episodes',(private_config-'episodeGuides')||jsonb_build_object('suggestions',$2::jsonb,'endings','[]'::jsonb),now() FROM work_versions WHERE work_id=$1 ORDER BY version DESC LIMIT 1`,
      [world.workId('cafe-moonlight'), JSON.stringify(whole)],
    );
    const cafe = await world.reader('case-11-cafe').open('cafe-moonlight');
    await cafe.say('창가에 앉는다', '미오가 수건을 건넨다.');
    const open = await ask(cafe);
    const pages = JSON.stringify([
      await reader.api.getWork(world.workId(featured[0])),
      await chat.view(),
      await reader.api.getWork(world.workId('cafe-moonlight')),
      await cafe.view(),
    ]);
    return {
      featuredWritten: works.every((work) =>
        work.publicSnapshot.episodes.every(
          (episode) =>
            new Set(
              work.privateConfig.episodeGuides.find((guide) => guide.episodeId === episode.id)
                ?.suggestions ?? [],
            ).size === 3,
        ),
      ),
      currentEpisodeInOrder: has(first.sent, ideas('ep-1')),
      followsProgress: has(second.sent, ideas('ep-2')) && none(second.sent, ideas('ep-1')),
      laterEpisodesHidden:
        all.length > 0 &&
        none(
          first.sent,
          all.filter((idea) => !ideas('ep-1').includes(idea)),
        ),
      noneAtFork: all.length > 0 && none(fork.sent, all),
      workWithoutEpisodes: has(open.sent, whole),
      worksWithoutDirections: free.items.length === 3,
      directionsStayPrivate: all.length > 0 && none(pages, [...all, ...whole]),
    };
  },
};
