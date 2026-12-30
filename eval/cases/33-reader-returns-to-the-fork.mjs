import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { storiesRoot } from '../../scripts/seed/stories.ts';
export default {
  title: '결말을 본 독자가 갈림길로 돌아가 다른 결말까지 간다',
  input:
    '「달 없는 궁」에서 "홀로 범인을 쫓는다"로 결말을 본 뒤 결말 카드의 "갈림길로 돌아가기"를 누르고, 다른 길을 골라 다시 끝까지 간다. 그다음 처음 본 결말로 돌아온다.',
  expected:
    '돌아가는 데 펄이 들지 않고, 같은 대화에서 고르기 전 장면이 다시 열린다. 읽은 길에는 표시가 있고, 두 번째 결말까지 모이며 첫 결말도 그대로 남는다.',
  criteria: {
    offeredAtTheEnding:
      '갈림길을 지난 결말 카드에만 돌아가기 버튼이 있고, 갈림길이 없던 결말 카드에는 없는가?',
    reopensTheDecision: '돌아간 자리가 고르기 전 장면이고 갈림길이 다시 열리는가?',
    freeAndInPlace: '펄과 대화 수가 그대로인가?',
    marksReadPath: '읽은 길 표시가 고른 길 하나에만 있고, 못 읽은 길의 결말은 새지 않는가?',
    reachesAnother: '다른 길을 골라 다른 결말에 닿고 모은 엔딩이 2개가 되는가?',
    firstEndingStays: '응답 넘기기로 처음 길을 고르면 처음 본 결말까지 다시 보이는가?',
  },
  async run(world) {
    const { getMessageBranch, latestLeaf } = await import('../../src/features/chat/messageTree.ts');
    const work = JSON.parse(
        await readFile(new URL('moonless-palace/work.json', storiesRoot), 'utf8'),
      ),
      { endings } = work.privateConfig;
    const reader = world.reader('case-33'),
      { api } = reader,
      chat = await reader.open('moonless-palace'),
      workId = world.workId('moonless-palace');
    const [other, first] = ['tell-king', 'go-alone'].map((id) =>
      work.publicSnapshot.episodes
        .flatMap((item) => item.choice?.options ?? [])
        .find((item) => item.id === id),
    );
    await chat.say('그릇을 살핀다', '윤서가 끄덕인다.\n{{episode:ep-1}}');
    await chat.say('냄새를 맡는다', '쓴 냄새가 난다.\n{{episode:ep-2}}');
    await chat.say('장부를 본다', '먹빛이 다르다.\n{{episode:ep-3}}');
    await chat.say(first.label, '후원으로 향한다.');
    await chat.say('등불을 든다', '발소리가 멎는다.\n{{episode:ep-5}}');
    const ended = await chat.view(),
      oldEnding = ended.chat.activeMessageId,
      pearls = (await api.getBalance()).available,
      chats = (await api.listChats()).length;
    const server = await createServer({
      appType: 'custom',
      logLevel: 'error',
      optimizeDeps: { noDiscovery: true },
      server: { hmr: false, middlewareMode: true },
    });
    try {
      const { MessageList } = await server.ssrLoadModule('/src/features/chat/MessageList.tsx'),
        { ReaderProvider } = await server.ssrLoadModule(
          '/src/features/discover/ReaderProvider.tsx',
        );
      const { ChoiceCards, branchStory, lastFork, readOptions } = await server.ssrLoadModule(
        '/src/features/chat/EpisodeProgress.tsx',
      );
      const screen = (view) =>
        renderToStaticMarkup(
          createElement(
            ReaderProvider,
            { api: {}, basePath: '' },
            createElement(MessageList, {
              messages: view.messages,
              activeId: view.chat.activeMessageId,
              episodes: view.episodes,
              stats: view.stats,
              workId,
              preview: { text: '', images: [], status: '', ending: null },
              busy: false,
              onAction() {},
              onSelect() {},
            }),
          ),
        );
      const path = (view) => getMessageBranch(view.messages, view.chat.activeMessageId),
        state = (view) => branchStory(view.episodes, view.stats, path(view));
      const plain = {
        ...ended,
        messages: ended.messages.map((message) => ({ ...message, story: null })),
      };
      const forkId = lastFork(path(ended)),
        back = await api.selectBranch(chat.id, forkId),
        open = state(back);
      const cards = renderToStaticMarkup(
        createElement(ChoiceCards, {
          state: open,
          read: readOptions(back.messages, open.awaiting?.id),
          disabled: false,
          onPick() {},
        }),
      );
      const same =
        (await api.getBalance()).available === pearls && (await api.listChats()).length === chats;
      await chat.say(other.label, '대전으로 향한다.');
      const chosen = await chat.view();
      for (const id of ['ep-4', 'ep-5'])
        if (!state(await chat.view()).finished)
          await chat.say('증거를 내민다', `임금이 고개를 든다.\n{{episode:${id}}}`);
      const second = await chat.view(),
        newEnding = path(second).at(-1).ending,
        collection = await api.getEndings(workId);
      const siblings = second.messages.filter((item) => item.parentMessageId === forkId),
        returned = await api.selectBranch(chat.id, latestLeaf(second.messages, siblings[0].id));
      return {
        offeredAtTheEnding:
          screen(ended).split('갈림길로 돌아가기').length === 2 &&
          !screen(plain).includes('갈림길로 돌아가기'),
        reopensTheDecision:
          back.chat.id === chat.id &&
          back.chat.activeMessageId === forkId &&
          open.awaiting?.choice.options.some((item) => item.id === other.id) &&
          !open.finished,
        freeAndInPlace: same,
        marksReadPath:
          cards.split('읽은 길').length === 2 &&
          cards.indexOf('읽은 길') > cards.indexOf(first.label) &&
          endings.every((item) => !cards.includes(item.title)),
        reachesAnother:
          state(chosen).choices.at(-1)?.optionId === other.id &&
          !!newEnding &&
          newEnding.id !== path(ended).at(-1).ending.id &&
          collection.reached === 2,
        firstEndingStays:
          siblings.length === 2 &&
          returned.chat.activeMessageId === oldEnding &&
          path(returned).at(-1).ending?.id === path(ended).at(-1).ending.id,
      };
    } finally {
      await server.close();
    }
  },
};
