import { storyState } from '../../../shared/episodes';
import type { ReaderApi, ChatView, CommentItem, NotificationItem } from '../readerApi';
import type { ChatDto, ChatEvent, ChatFolderDto, MessageDto } from '../../../shared/contracts';
import { fixtureWorks } from './works';
export function createDevelopmentApi({
  storage,
  delay = 70,
}: { storage?: Storage; delay?: number } = {}): ReaderApi {
  const key = 'iruka-reader-development-v1';
  let chats: ChatView[] = [];
  try {
    chats = JSON.parse(storage?.getItem(key) ?? '[]');
    if (!Array.isArray(chats)) chats = [];
  } catch {
    chats = [];
  }
  let available = Number(storage?.getItem(`${key}-credits`) ?? 30);
  if (!Number.isFinite(available) || available < 0) available = 30;
  const persist = () => {
    storage?.setItem(key, JSON.stringify(chats));
    storage?.setItem(`${key}-credits`, String(available));
  };
  const copy = <T>(value: T): T => structuredClone(value);
  const find = (id: string) => {
    const view = chats.find((item) => item.chat.id === id);
    if (!view) throw new Error('대화를 찾을 수 없어요.');
    return view;
  };
  const wait = (signal?: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      signal?.throwIfAborted();
      const abort = () => {
        clearTimeout(timer);
        reject(new DOMException('중단됨', 'AbortError'));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', abort);
        resolve();
      }, delay);
      signal?.addEventListener('abort', abort, { once: true });
    });
  const responses = new Map<string, { body: string; events: ChatEvent[] }>();
  const folders: ChatFolderDto[] = [];
  const favorites = new Set<string>();
  const titles = new Map<string, string>(),
    chatFolders = new Map<string, string | null>();
  const libraryKey = `${key}-library`;
  try {
    const value = JSON.parse(storage?.getItem(libraryKey) ?? '{}');
    if (Array.isArray(value.folders))
      folders.push(
        ...value.folders.filter(
          (item: ChatFolderDto) => typeof item?.id === 'string' && typeof item?.name === 'string',
        ),
      );
    if (Array.isArray(value.favorites))
      for (const id of value.favorites) if (typeof id === 'string') favorites.add(id);
    if (Array.isArray(value.titles))
      for (const entry of value.titles)
        if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string')
          titles.set(entry[0], entry[1]);
    if (Array.isArray(value.chatFolders))
      for (const entry of value.chatFolders)
        if (
          Array.isArray(entry) &&
          typeof entry[0] === 'string' &&
          (typeof entry[1] === 'string' || entry[1] === null)
        )
          chatFolders.set(entry[0], entry[1]);
  } catch {
    /* Existing development conversation storage remains untouched. */
  }
  const persistLibrary = () =>
    storage?.setItem(
      libraryKey,
      JSON.stringify({
        folders,
        favorites: [...favorites],
        titles: [...titles],
        chatFolders: [...chatFolders],
      }),
    );
  const comments = new Map<string, CommentItem[]>();
  const notifications: NotificationItem[] = [
    {
      id: 'notice-1',
      kind: 'favorite',
      workId: fixtureWorks[0]?.id ?? null,
      body: `누군가 「${fixtureWorks[0]?.title ?? '작품'}」을 찜했어요.`,
      createdAt: new Date().toISOString(),
      read: false,
    },
  ];
  const activity = (view: ChatView) => view.messages.at(-1)?.createdAt ?? view.chat.createdAt;
  return {
    async listWorks({ query = '', tag = '', mode = '', offset = 0 } = {}) {
      await wait();
      return copy(
        fixtureWorks
          .filter(
            (work) =>
              (!query || `${work.title} ${work.description}`.includes(query)) &&
              (!tag || work.tags.includes(tag)) &&
              (!mode || work.mode === mode),
          )
          .slice(offset, offset + 60),
      );
    },
    async getWork(id) {
      await wait();
      const work = fixtureWorks.find((item) => item.id === id);
      if (!work) throw new Error('작품을 찾을 수 없어요.');
      return copy(work);
    },
    async getRanking() {
      await wait();
      return [];
    },
    async listChats({ workId, folderId, offset = 0, limit = 50 } = {}) {
      await wait();
      return copy(
        chats
          .filter(
            (view) =>
              (!workId || view.chat.workId === workId) &&
              (!folderId ||
                (folderId === 'unfiled'
                  ? !chatFolders.get(view.chat.id)
                  : chatFolders.get(view.chat.id) === folderId)),
          )
          .sort((a, b) => Date.parse(activity(b)) - Date.parse(activity(a)))
          .slice(offset, offset + limit)
          .map((view) => ({
            chat: view.chat,
            title: titles.get(view.chat.id) ?? view.title,
            folderId: chatFolders.get(view.chat.id) ?? null,
            updatedAt: activity(view),
            preview: view.messages.at(-1)?.content ?? '',
            coverUrl: null,
          })),
      );
    },
    async listFolders() {
      return copy(folders);
    },
    async saveFolder(name, id) {
      const folder = id ? folders.find((item) => item.id === id) : undefined;
      if (id && !folder) throw new Error('폴더를 찾을 수 없어요.');
      if (folder) folder.name = name;
      else folders.push({ id: crypto.randomUUID(), name });
      persistLibrary();
      return copy(folder ?? folders.at(-1)!);
    },
    async deleteFolder(id) {
      const index = folders.findIndex((item) => item.id === id);
      if (index >= 0) folders.splice(index, 1);
      for (const [chatId, folder] of chatFolders) if (folder === id) chatFolders.set(chatId, null);
      persistLibrary();
    },
    async updateChat(id, input) {
      const view = find(id);
      if (input.title !== undefined) {
        if (input.title === null) titles.delete(id);
        else titles.set(id, input.title);
      }
      if (input.folderId !== undefined) chatFolders.set(id, input.folderId);
      persistLibrary();
      return { ...copy(view), title: titles.get(id) ?? view.title };
    },
    async deleteChat(id) {
      find(id);
      chats = chats.filter((item) => item.chat.id !== id);
      titles.delete(id);
      chatFolders.delete(id);
      persistLibrary();
      persist();
    },
    async listFavorites(offset = 0) {
      return copy(fixtureWorks.filter((work) => favorites.has(work.id)).slice(offset, offset + 60));
    },
    async getFavorite(id) {
      return { saved: favorites.has(id) };
    },
    async setFavorite(id, saved) {
      saved ? favorites.add(id) : favorites.delete(id);
      persistLibrary();
      return { saved };
    },
    async listComments(workId) {
      const items = comments.get(workId) ?? [];
      return copy({ comments: items, total: items.length });
    },
    async addComment(workId, body) {
      const text = body.trim();
      if (!text || text.length > 300) throw new Error('댓글은 1~300자로 적어 주세요.');
      const item: CommentItem = {
        id: crypto.randomUUID(),
        body: text,
        authorName: '여행자',
        createdAt: new Date().toISOString(),
        mine: true,
        canHide: false,
      };
      comments.set(workId, [item, ...(comments.get(workId) ?? [])]);
      return copy(item);
    },
    async removeComment(workId, commentId) {
      comments.set(
        workId,
        (comments.get(workId) ?? []).filter((item) => item.id !== commentId),
      );
    },
    async listNotifications() {
      return copy({
        items: notifications,
        unread: notifications.filter((item) => !item.read).length,
      });
    },
    async readNotifications() {
      for (const item of notifications) item.read = true;
    },
    async getEndings(workId) {
      const work = fixtureWorks.find((item) => item.id === workId);
      const reached = new Set(
        chats
          .filter((view) => view.chat.workId === workId)
          .flatMap((view) =>
            view.messages.flatMap((item) => (item.ending ? [item.ending.id] : [])),
          ),
      );
      const slots = work?.endingCount
        ? Array.from({ length: work.endingCount }, (_, n) =>
            n === 0
              ? { id: 'quiet-evening', title: '다시 만날 저녁' }
              : { id: `ending-${n}`, title: `엔딩 ${n + 1}` },
          )
        : [];
      const endings = slots.map((e) =>
        reached.has(e.id) ? { ...e, reached: true } : { id: e.id, title: null, reached: false },
      );
      const mine = chats
        .filter((view) => view.chat.workId === workId)
        .flatMap((view) => view.messages);
      return {
        total: endings.length,
        reached: endings.filter((e) => e.reached).length,
        endings,
        visited: {
          episodes: mine.flatMap((item) => (item.episode ? [item.episode.id] : [])),
          options: mine.flatMap((item) => (item.story?.choice ? [item.story.choice.optionId] : [])),
        },
      };
    },
    async listPersonas() {
      return [
        {
          id: 'persona-1',
          userId: 'fixture-user',
          name: '여행자',
          description: '처음 찾아온 여행자',
          createdAt: new Date().toISOString(),
        },
      ];
    },
    async getModels() {
      return [{ id: 'test', name: '테스트 모델', credits: 1, available: true }];
    },
    async getBalance() {
      return { available, reserved: 0 };
    },
    async deleteAccount(): Promise<{ deleted: boolean }> {
      throw new Error('개발 미리보기에서는 탈퇴할 수 없어요.');
    },
    async startChat(input) {
      const work = fixtureWorks.find((item) => item.id === input.workId);
      const opening = work?.snapshot?.openings.find((item) => item.id === input.openingId);
      if (!work || !opening) throw new Error('시작 상황을 확인해 주세요.');
      const chat: ChatDto = {
        id: crypto.randomUUID(),
        userId: 'fixture-user',
        workId: work.id,
        workVersionId: work.publishedVersionId!,
        personaSnapshot: input.personaId
          ? { name: '여행자', description: '처음 찾아온 여행자' }
          : null,
        activeMessageId: null,
        createdAt: new Date().toISOString(),
      };
      const message: MessageDto = {
        id: crypto.randomUUID(),
        chatId: chat.id,
        parentMessageId: null,
        role: 'assistant',
        content: opening.firstMessage,
        createdAt: chat.createdAt,
      };
      chat.activeMessageId = message.id;
      chats.unshift({
        chat,
        title: work.title,
        endingCount: work.endingCount,
        episodes: copy(work.snapshot?.episodes ?? []),
        stats: copy(work.snapshot?.stats ?? []),
        characters: copy(work.snapshot?.characters ?? []),
        messages: [message],
        memo: '',
        guide: work.snapshot?.playGuide ?? '',
        suggestedReplies: opening.suggestedReplies,
      });
      persist();
      return copy(chat);
    },
    async getChat(id) {
      await wait();
      const view = find(id);
      return { ...copy(view), title: titles.get(id) ?? view.title };
    },
    async saveMemo(id, memo) {
      find(id).memo = memo;
      persist();
    },
    async listMemories() {
      return [];
    },
    async editMemory(): Promise<never> {
      throw new Error('개발 미리보기에는 기억이 없어요.');
    },
    async deleteMemory(): Promise<void> {
      throw new Error('개발 미리보기에는 기억이 없어요.');
    },
    async suggestReplies() {
      await wait();
      return [
        '그 풍경, 같이 보러 갈래요?',
        '*창가로 다가가 밖을 내다본다*',
        '사실 말하지 못한 게 있어요.',
      ];
    },
    async branchChat(id, messageId) {
      const source = find(id),
        messages: ChatView['messages'] = [];
      let cursor = source.messages.find((item) => item.id === messageId);
      if (!cursor) throw new Error('메시지를 찾을 수 없어요.');
      while (cursor) {
        messages.unshift(copy(cursor));
        cursor = source.messages.find((item) => item.id === cursor!.parentMessageId);
      }
      const view = copy(source);
      view.chat.id = crypto.randomUUID();
      view.chat.createdAt = new Date().toISOString();
      let parentId: string | null = null;
      view.messages = messages.map((message) => {
        const next = {
          ...message,
          id: crypto.randomUUID(),
          chatId: view.chat.id,
          parentMessageId: parentId,
        };
        parentId = next.id;
        return next;
      });
      view.chat.activeMessageId = parentId;
      chats.unshift(view);
      persist();
      return copy(view);
    },
    async selectBranch(id, messageId) {
      const view = find(id);
      if (messageId && !view.messages.some((item) => item.id === messageId))
        throw new Error('메시지를 찾을 수 없어요.');
      view.chat.activeMessageId = messageId;
      persist();
      return copy(view);
    },
    async editMessage(id, messageId, content) {
      const view = find(id),
        message = view.messages.find((item) => item.id === messageId);
      if (!message) throw new Error('메시지를 찾을 수 없어요.');
      message.content = content;
      persist();
      return copy(view);
    },
    async deleteMessage(id, messageId) {
      const view = find(id);
      const parent = view.messages.find((item) => item.id === messageId)?.parentMessageId ?? null;
      const removed = new Set([messageId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const message of view.messages)
          if (
            message.parentMessageId &&
            removed.has(message.parentMessageId) &&
            !removed.has(message.id)
          ) {
            removed.add(message.id);
            changed = true;
          }
      }
      view.messages = view.messages.filter((item) => !removed.has(item.id));
      if (view.chat.activeMessageId && removed.has(view.chat.activeMessageId))
        view.chat.activeMessageId = parent;
      persist();
      return copy(view);
    },
    async *streamTurn(id, body, { idempotencyKey, signal }) {
      const payload = JSON.stringify({ id, body });
      const replay = responses.get(idempotencyKey);
      if (replay) {
        if (replay.body !== payload) throw new Error('멱등 요청이 달라요.');
        yield* copy(replay.events);
        return;
      }
      if (available < 1) throw new Error('펄이 부족해요.');
      const view = find(id);
      const turnId = crypto.randomUUID(),
        requestId = crypto.randomUUID();
      let sequence = 0;
      const events: ChatEvent[] = [];
      const emit = (event: ChatEvent) => {
        events.push(event);
        return event;
      };
      yield emit({ type: 'ready', turnId, requestId, sequence: sequence++ });
      const reply =
        '*창문 너머로 조용한 바람이 지나간다.*\n@서하@ ' +
        (body.content.includes('엔딩')
          ? '이 이야기는 여기서 잠시 쉬어 가도 좋겠어요. 다음에 또 만나요.'
          : '그 이야기를 조금 더 들려주실래요? 당신이 발견한 풍경이 궁금해요.');
      for (const text of reply.match(/.{1,7}/gs) ?? []) {
        await wait(signal);
        yield emit({ type: 'delta', text, requestId, sequence: sequence++ });
      }
      yield emit({
        type: 'status',
        status: '장소: 창가 · 시간: 저녁',
        requestId,
        sequence: sequence++,
      });
      if (body.content.includes('이미지'))
        yield emit({
          type: 'image',
          url: fixtureWorks[0].coverUrl!,
          alt: '밤하늘과 창문',
          requestId,
          sequence: sequence++,
        });
      const story = storyState(
        view.episodes ?? [],
        view.messages.map((item) => ({
          episodes: item.episode ? [item.episode.id] : [],
          choice: item.story?.choice ?? null,
          stats: item.story?.stats,
        })),
        view.stats ?? [],
      );
      const option = story.awaiting?.choice?.options.find(
        (item) => item.label === body.content.trim(),
      );
      const choice = option ? { episodeId: story.awaiting!.id, optionId: option.id } : null;
      const position = choice
        ? storyState(
            view.episodes ?? [],
            [
              ...view.messages.map((item) => ({
                episodes: item.episode ? [item.episode.id] : [],
                choice: item.story?.choice ?? null,
                stats: item.story?.stats,
              })),
              { choice },
            ],
            view.stats ?? [],
          )
        : story;
      const episode =
        body.content.includes('목표') && !position.awaiting
          ? (position.current ?? undefined)
          : undefined;
      const statChanges: Record<string, number> =
        body.content.includes('신뢰') && view.stats?.some((item) => item.id === 'trust')
          ? { trust: 1 }
          : {};
      if (episode)
        yield emit({
          type: 'episode',
          episodeId: episode.id,
          title: episode.title,
          requestId,
          sequence: sequence++,
        });
      if (choice || Object.keys(statChanges).length)
        yield emit({ type: 'story', choice, stats: statChanges, requestId, sequence: sequence++ });
      if (body.content.includes('엔딩'))
        yield emit({
          type: 'ending',
          endingId: 'quiet-evening',
          title: '다시 만날 저녁',
          requestId,
          sequence: sequence++,
        });
      signal?.throwIfAborted();
      const user = view.messages.find(
        (item) =>
          item.role === 'user' && item.id === body.parentMessageId && item.content === body.content,
      ) ?? {
        id: crypto.randomUUID(),
        chatId: id,
        parentMessageId: body.parentMessageId,
        role: 'user' as const,
        content: body.content,
        createdAt: new Date().toISOString(),
      };
      if (!view.messages.some((item) => item.id === user.id)) view.messages.push(user);
      const message = {
        id: crypto.randomUUID(),
        chatId: id,
        parentMessageId: user.id,
        role: 'assistant' as const,
        content: reply,
        createdAt: new Date().toISOString(),
        images: body.content.includes('이미지')
          ? [{ url: fixtureWorks[0].coverUrl!, alt: '밤하늘과 창문' }]
          : [],
        status: '장소: 창가 · 시간: 저녁',
        ending: body.content.includes('엔딩')
          ? {
              id: 'quiet-evening',
              title: '다시 만날 저녁',
              text: '창밖의 불빛이 하나씩 꺼지고, 서하는 마지막까지 남은 찻잔을 당신 쪽으로 밀어 놓았다.\n\n“다음에는 제가 먼저 이야기할게요.” 약속은 짧았지만, 돌아가는 길은 조금도 어둡지 않았다.',
            }
          : null,
        episode: episode ? { id: episode.id, title: episode.title } : null,
        story: choice || Object.keys(statChanges).length ? { choice, stats: statChanges } : null,
      };
      view.messages.push(message);
      view.chat.activeMessageId = message.id;
      available--;
      persist();
      yield emit({
        type: 'usage',
        inputTokens: 0,
        outputTokens: 0,
        credits: 1,
        requestId,
        sequence: sequence++,
      });
      const done: ChatEvent = {
        type: 'done',
        turnId,
        status: 'completed',
        messageId: message.id,
        requestId,
        sequence: sequence++,
      };
      events.push(done);
      responses.set(idempotencyKey, { body: payload, events });
      yield done;
    },
  };
}
