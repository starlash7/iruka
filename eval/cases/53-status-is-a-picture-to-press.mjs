import { readdir, readFile } from 'node:fs/promises';
import { pointTrail, statusKind, valueTrail } from '../../src/features/chat/statusKind.ts';
import { storiesRoot } from '../../scripts/seed/stories.ts';

const works = storiesRoot;
export default {
  title: '상태창의 값마다 뜻에 맞는 그림이 있고, 언제 바뀌었는지 되짚을 수 있다',
  input:
    '공식 작품이 상태창에 쓰는 모든 이름표와 점수, 장소가 두 번 바뀌고 단서를 두 번 얻은 대화.',
  expected:
    '이름표는 장소·시각·사람·물건 같은 그림으로 바뀐다. 값을 누르면 실제로 바뀐 장면만 나온다.',
  criteria: {
    labelsHavePictures: '뜻을 알 수 있는 이름표가 모두 제 그림을 받는가?',
    pointsHavePictures: '모든 점수가 제 그림을 받는가?',
    narrowWordWins: '"이 층의 규칙"은 규칙, "해가 지기까지"는 남은 시간으로 읽는가?',
    onlyRealChanges: '같은 값이 이어진 답변은 빼고 바뀐 장면만 나오는가?',
    pointsStayInRange: '최댓값을 넘겨 준 점수는 실제로 오른 만큼만 나오는가?',
  },
  needsStories: ['labelsHavePictures'],
  async run() {
    const texts = await Promise.all(
        (await readdir(works)).map(async (name) =>
          JSON.parse(await readFile(new URL(`${name}/work.json`, works), 'utf8')),
        ),
      ),
      found = (value, key) =>
        value && typeof value === 'object'
          ? Object.entries(value).flatMap(([name, item]) =>
              name === key ? [item] : found(item, key),
            )
          : [],
      labels = found(texts, 'statusTemplate').flatMap((text) =>
        text
          .split('\n')
          .map((line) => line.split(':')[0].trim())
          .filter(Boolean),
      ),
      points = found(texts, 'stats')
        .flat()
        .flatMap((stat) => stat.label ?? []),
      // These name nothing one picture could stand for.
      open = ['오늘 늘어난 것', '달라진 미래'],
      path = [
        { id: 'a', status: '장소: 약방', story: { stats: { clue: 3 } } },
        { id: 'b', status: '장소: 약방', story: null },
        { id: 'c', status: '장소: 후원', story: { stats: { clue: 3 } } },
        { id: 'd', status: '장소: 후원', story: { stats: { clue: 1 } } },
      ],
      plain = [...labels, ...points].filter((label) => statusKind(label) === 'other');
    return {
      labelsHavePictures: labels.length > 60 && plain.every((label) => open.includes(label)),
      pointsHavePictures:
        points.length > 5 && points.every((label) => statusKind(label) !== 'other'),
      narrowWordWins:
        statusKind('이 층의 규칙') === 'rule' && statusKind('해가 지기까지') === 'until',
      onlyRealChanges:
        valueTrail(path, '장소')
          .map((moment) => `${moment.messageId}:${moment.value}`)
          .join() === 'a:약방,c:후원',
      pointsStayInRange:
        pointTrail(path, { id: 'clue', initial: 0, min: 0, max: 5 })
          .map((moment) => `${moment.messageId}:${moment.change}:${moment.value}`)
          .join() === 'a:3:3,c:2:5',
    };
  },
};
