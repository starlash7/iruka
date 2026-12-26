import { openChatRoom } from '../chatRoom.mjs';

export default {
  title: '대화 화면이 작품 그림으로 시작하고, 그림보다 먼저 시작한 대화에도 그림이 나온다',
  input:
    '「달 없는 궁」 첫 장면을 열고 1화를 마친다. 다른 대화 하나는 그림을 붙이기 전 판으로 되돌려 다시 연다.',
  expected:
    '첫 장면 위와 회차가 끝난 카드에 작품 그림이 있다. 옛 판의 대화는 지금 공개된 판의 배너와 인물 그림만 빌려 오고, 이야기와 저장된 판은 그대로다.',
  criteria: {
    startsWithArt: '첫 메시지보다 먼저 작품 배너가 나오는가?',
    episodeEndsWithArt: '회차가 끝난 카드에 작품 그림이 있는가?',
    oldChatGetsArt: '그림이 없던 판의 대화에도 배너와 모든 인물 그림이 나오는가?',
    oldChatKeepsItsStory: '빌린 것은 그림뿐이고 저장된 판, 본문, 회차는 그대로인가?',
    nothingPrivate: '빌려 온 판의 비공개 설정이 응답에 없는가?',
  },
  async run(world) {
    const reader = world.reader('case-47'),
      chat = await reader.open('moonless-palace'),
      first = await chat.view();
    await chat.say('그릇을 들어 냄새를 맡는다', '*쓴 냄새가 난다.*\n{{episode:ep-1}}');
    const draw = async (view) => {
        const room = await openChatRoom(view);
        try {
          return room.draw();
        } finally {
          await room.close();
        }
      },
      opening = await draw(first),
      later = await draw(await chat.view());

    const old = await reader.open('moonless-palace'),
      before = await old.view(),
      {
        rows: [bare],
      } = await world.db.query(
        `SELECT id,public_snapshot FROM work_versions WHERE work_id=$1 ORDER BY version LIMIT 1`,
        [world.workId('moonless-palace')],
      );
    await world.beganBeforeArt(old.id);
    const after = await old.view(),
      {
        rows: [stored],
      } = await world.db.query(
        'SELECT c.work_version_id,v.public_snapshot FROM chats c JOIN work_versions v ON v.id=c.work_version_id WHERE c.id=$1',
        [old.id],
      ),
      {
        rows: [latest],
      } = await world.db.query(
        'SELECT private_config FROM work_versions WHERE work_id=$1 ORDER BY version DESC LIMIT 1',
        [world.workId('moonless-palace')],
      );
    const text = JSON.stringify(after),
      words = (view) =>
        JSON.stringify([view.title, view.messages.map((item) => item.content), view.episodes]);
    return {
      startsWithArt:
        !!first.bannerUrl &&
        opening.includes('class="chat-scene"') &&
        opening.indexOf(first.bannerUrl, opening.indexOf('class="chat-scene"')) <
          opening.indexOf('data-message-id') &&
        opening.indexOf('class="chat-scene"') < opening.indexOf('data-message-id'),
      episodeEndsWithArt: /class="chat-episode-complete[^"]*"[^>]*><img[^>]*\/stories\//.test(
        later,
      ),
      oldChatGetsArt:
        !JSON.stringify(bare.public_snapshot).includes('/stories/moonless-palace/') &&
        after.bannerUrl === before.bannerUrl &&
        after.characters.length > 0 &&
        after.characters.every(
          (item) =>
            item.imageUrl &&
            item.imageUrl === before.characters.find((c) => c.id === item.id).imageUrl,
        ),
      oldChatKeepsItsStory:
        stored.work_version_id === bare.id &&
        JSON.stringify(stored.public_snapshot) === JSON.stringify(bare.public_snapshot) &&
        words(after) === words(before),
      nothingPrivate:
        !text.includes(latest.private_config.systemPrompt.slice(0, 40)) &&
        latest.private_config.endings.every((item) => !text.includes(item.text.slice(0, 30))),
    };
  },
};
