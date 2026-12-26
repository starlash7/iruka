import { openChatRoom, resource } from '../chatRoom.mjs';
export default {
  title: '대화 화면에는 이야기와 입력창만 남는다',
  input:
    '「막차는 던전행」 첫 장면을 모든 음성이 녹음된 상태로 연다. 펄은 30개, 그다음에는 1개만 있다.',
  expected:
    '제목은 한 번만 나오고 펄 잔액·모델 선택·목표·수치는 접혀 있다. 듣기는 맨 위 줄에 있다. 펄이 모자랄 때는 알려 준다.',
  criteria: {
    titleOnce: '작품 제목이 화면에 한 번만 나오는가?',
    toolsTucked: '펄 잔액과 모델 선택이 설정을 열기 전에는 보이지 않는가?',
    progressFolded: '회차 이름은 보이고 목표와 수치는 접혀 있는가?',
    listenOnTop: '듣기 버튼이 맨 위 줄에 하나만 있는가?',
    shortageTold: '펄이 모자라면 그때는 알려 주는가?',
  },
  async run(world) {
    const { recordingList } = await import('../../scripts/media/recordingList.ts');
    const view = await (await world.reader('case-19').open('last-train-dungeon')).view(),
      voices = (await recordingList()).map((item) => item.id);
    const room = await openChatRoom(view, { voices });
    try {
      const html = room.draw();
      const shown = html.replace(
          /<details(?![^>]* open)[^>]*>(<summary[\s\S]*?<\/summary>)[\s\S]*?<\/details>/g,
          '$1',
        ),
        text = shown.replace(/<[^>]*>/g, '\n'),
        header = /<header[\s\S]*?<\/header>/.exec(html)[0];
      room.state.balance = resource({ available: 1 });
      return {
        titleOnce: text.split(view.title).length === 2,
        toolsTucked: !/펄/.test(text) && !/모델 이름/.test(text),
        progressFolded:
          text.includes(view.episodes[0].title) &&
          html.includes(view.episodes[0].goal) &&
          !text.includes(view.episodes[0].goal) &&
          !text.includes(view.stats[0].label),
        listenOnTop:
          html.split('AI 음성으로 듣기').length > 1 &&
          html.split('listen-button').length === 2 &&
          header.includes('listen-button'),
        shortageTold: room.draw().includes('펄이 부족해요.'),
      };
    } finally {
      await room.close();
    }
  },
};
