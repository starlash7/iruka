export default {
  title: '답이 길어져도 화면이 따라가고, 독자가 위를 볼 때만 멈춘다',
  input:
    '맨 아래에서 답을 기다리는데 스크롤이 보고되는 사이에 결말 카드가 붙어 글이 900px 길어진다. 그다음 위로 올려 앞 장면을 읽다가 다시 맨 아래로 내려온다.',
  expected:
    '글이 길어진 것만으로는 따라가기가 풀리지 않는다. 결말이 화면 밖에 숨거나 "새 응답" 버튼이 저절로 뜨지 않는다.',
  criteria: {
    growthKeepsFollowing: '독자가 움직이지 않았는데 글만 길어지면 계속 따라가는가?',
    lookingUpStops: '위로 올리면 멈추고, 조금 내려도 맨 아래가 아니면 멈춘 채로 있는가?',
    bottomResumes: '맨 아래로 돌아오면 다시 따라가는가?',
  },
  async run() {
    const { followsLatest } = await import('../../src/features/chat/reading.ts');
    const grown = followsLatest(true, { top: 400, previousTop: 400, fromBottom: 900 }),
      up = followsLatest(true, { top: 100, previousTop: 400, fromBottom: 1200 }),
      down = followsLatest(false, { top: 300, previousTop: 100, fromBottom: 1000 });
    return {
      growthKeepsFollowing: grown === true,
      lookingUpStops: up === false && down === false,
      bottomResumes: followsLatest(false, { top: 1300, previousTop: 300, fromBottom: 0 }) === true,
    };
  },
};
