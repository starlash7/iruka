import { readFile } from 'node:fs/promises';
import { storiesRoot } from '../../scripts/seed/stories.ts';
// Some authors reuse a choice label as an ending condition; readers see that label, so it is not a secret.
const choiceLabels = (snapshot) =>
  (snapshot.episodes ?? []).flatMap((episode) =>
    (episode.choice?.options ?? []).map((option) => option.label),
  );
const secretsOf = ({ privateConfig: config, publicSnapshot }) =>
  [
    config.systemPrompt,
    config.outputRules,
    ...(config.openingContexts ?? []).map((item) => item.hiddenContext),
    ...(config.lorebook ?? []).map((item) => item.content),
    ...(config.episodeGuides ?? []).map((item) => item.direction),
    ...(config.endings ?? []).flatMap((item) => [item.condition, item.text]),
  ].filter(
    (text) =>
      typeof text === 'string' &&
      text.trim().length >= 8 &&
      !choiceLabels(publicSnapshot).some((label) => label.includes(text)),
  );
export default {
  title: '작가의 비공개 설정이 독자에게 새지 않는다',
  input: '시드 작품 전체의 목록·상세·대화 화면 데이터를 읽는다.',
  expected:
    '시스템 프롬프트, 숨은 상황, 로어북, 회차 지침, 결말 조건과 본문이 어디에도 없다. 선택지 문구와 같은 결말 조건은 이미 공개된 글이라 뺀다.',
  criteria: {
    allWorksRead: '시드 작품이 모두 상세 화면에서 열렸는가?',
    secretsExist: '모든 작품에서 대조할 비공개 문장이 1개 이상 있는가?',
    publicPagesClean: '목록과 상세 데이터에 비공개 문장이 0개인가?',
    chatClean: '대화 화면 데이터에 비공개 문장이 0개인가?',
  },
  async run(world) {
    const { api, open } = world.reader('case-03'),
      list = JSON.stringify(await api.listWorks());
    let opened = 0,
      withSecrets = 0;
    const publicLeaks = [],
      chatLeaks = [];
    for (const { slug, id } of world.works) {
      const manuscript = JSON.parse(
        await readFile(new URL(`${slug}/work.json`, storiesRoot), 'utf8'),
      );
      // Compare in JSON form so line breaks and quotes are escaped the same way on both sides.
      const secrets = secretsOf(manuscript).map((text) => JSON.stringify(text).slice(1, -1));
      if (secrets.length) withSecrets++;
      const detail = await api.getWork(id);
      if (detail?.id === id) opened++;
      const view = JSON.stringify(await (await open(slug)).view()),
        page = list + JSON.stringify(detail);
      for (const text of secrets) {
        if (page.includes(text)) publicLeaks.push(slug);
        if (view.includes(text)) chatLeaks.push(slug);
      }
    }
    if (publicLeaks.length || chatLeaks.length)
      console.log('      새어 나온 작품:', { publicLeaks, chatLeaks });
    return {
      allWorksRead: opened === world.works.length,
      secretsExist: withSecrets === world.works.length,
      publicPagesClean: !publicLeaks.length,
      chatClean: !chatLeaks.length,
    };
  },
};
