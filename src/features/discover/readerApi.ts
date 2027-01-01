import { createApiClient, type ApiClientOptions } from '../../shared/apiClient.ts';
import type {
  ChatDto,
  StoryMemoryDto,
  ChatEvent,
  ChatFolderDto,
  CreditBalanceDto,
  MessageDto,
  PersonaDto,
  PublicWorkDetailDto,
  PublicWorkDto,
  TurnRequest,
} from '../../shared/contracts.ts';
import type { Episode, StoryStat, StoryStep } from '../../shared/episodes.ts';
export interface WorkQuery {
  query?: string;
  tag?: string;
  mode?: string;
  offset?: number;
  endings?: boolean;
}
export interface ChatSummary {
  chat: ChatDto;
  title: string;
  preview: string;
  coverUrl: string | null;
  folderId?: string | null;
  updatedAt?: string;
}
export interface ChatQuery {
  workId?: string;
  folderId?: string;
  offset?: number;
  limit?: number;
}
export interface ReaderMessage extends MessageDto {
  images?: { url: string; alt: string }[];
  status?: string;
  ending?: {
    id: string;
    title: string;
    /** The author's closing passage; absent on older servers. */ text?: string;
  } | null;
  episode?: { id: string; title: string } | null;
  story?: StoryStep | null;
}
export interface ChatView {
  chat: ChatDto;
  title: string;
  coverUrl?: string | null;
  bannerUrl?: string | null;
  characters?: Array<{ id: string; name: string; imageUrl: string | null; caption?: string }>;
  messages: ReaderMessage[];
  memo: string;
  guide: string;
  suggestedReplies: string[];
  pendingTurn?: { id: string; status: string } | null;
  episodes?: Episode[];
  stats?: StoryStat[];
  endingCount?: number;
}
export interface CommentItem {
  id: string;
  body: string;
  authorName: string;
  createdAt: string;
  mine: boolean;
  canHide: boolean;
}
export interface NotificationItem {
  id: string;
  kind: 'comment' | 'favorite' | 'purchase' | 'settlement';
  workId: string | null;
  body: string;
  createdAt: string;
  read: boolean;
}
export interface EndingCollection {
  total: number;
  reached: number;
  endings: Array<{ id: string; title: string | null; reached: boolean }>;
  visited?: { episodes: string[]; options: string[] };
}
export interface ModelOption {
  id: string;
  name: string;
  credits: number | null;
  available: boolean;
}
export interface ReaderApi {
  loadImage?(url: string, signal?: AbortSignal): Promise<Blob>;
  listWorks(query?: WorkQuery): Promise<PublicWorkDto[]>;
  getWork(id: string): Promise<PublicWorkDetailDto>;
  getRanking(): Promise<PublicWorkDto[]>;
  listChats(query?: ChatQuery): Promise<ChatSummary[]>;
  listFolders(): Promise<ChatFolderDto[]>;
  saveFolder(name: string, id?: string): Promise<ChatFolderDto>;
  deleteFolder(id: string): Promise<void>;
  updateChat(
    id: string,
    input: { title?: string | null; folderId?: string | null },
  ): Promise<ChatView>;
  deleteChat(id: string): Promise<void>;
  listFavorites(offset?: number): Promise<PublicWorkDto[]>;
  getFavorite(id: string): Promise<{ saved: boolean }>;
  setFavorite(id: string, saved: boolean): Promise<{ saved: boolean }>;
  listComments(
    workId: string,
    offset?: number,
  ): Promise<{ comments: CommentItem[]; total: number }>;
  addComment(workId: string, body: string): Promise<CommentItem>;
  removeComment(workId: string, commentId: string): Promise<void>;
  listNotifications(): Promise<{ items: NotificationItem[]; unread: number }>;
  readNotifications(): Promise<void>;
  getEndings(workId: string): Promise<EndingCollection>;
  listPersonas(): Promise<PersonaDto[]>;
  getModels(): Promise<ModelOption[]>;
  getBalance(): Promise<CreditBalanceDto>;
  /** Withdraws the signed-in account (server erases personal data). */
  deleteAccount(): Promise<{ deleted: boolean }>;
  startChat(input: {
    workId: string;
    openingId: string;
    personaId: string | null;
    model: string;
  }): Promise<ChatDto>;
  getChat(id: string): Promise<ChatView>;
  saveMemo(id: string, memo: string): Promise<void>;
  /** What the story remembers on the path being read, oldest first. */
  listMemories(id: string): Promise<StoryMemoryDto[]>;
  editMemory(id: string, memoryId: string, content: string): Promise<StoryMemoryDto>;
  deleteMemory(id: string, memoryId: string): Promise<void>;
  /** Free reply ideas for the latest assistant message (server picks the model; daily cap per user). */
  suggestReplies(id: string): Promise<string[]>;
  editMessage(chatId: string, messageId: string, content: string): Promise<ChatView>;
  deleteMessage(chatId: string, messageId: string): Promise<ChatView>;
  selectBranch(chatId: string, messageId: string | null): Promise<ChatView>;
  branchChat?(chatId: string, messageId: string): Promise<ChatView>;
  streamTurn(
    id: string,
    body: TurnRequest,
    options: { idempotencyKey: string; signal?: AbortSignal },
  ): AsyncIterable<ChatEvent>;
  /** Stops a reply that is being written; its pearls come back. */
  stopTurn(chatId: string, turnId: string): Promise<void>;
}
/** Unavailable endpoints fail explicitly until A/D and the common owner mount them. */
export function createReaderApi(options: ApiClientOptions): ReaderApi {
  const client = createApiClient(options);
  const publicClient = createApiClient({ ...options, getAccessToken: async () => null });
  const read = async <T>(path: string, init?: RequestInit) =>
    (await client.request<T>(path, init)).data;
  const readPublic = async <T>(path: string) => (await publicClient.request<T>(path)).data;
  // Two parts of a work page need the endings at the same moment; they share one answer.
  const endings = new Map<string, Promise<EndingCollection>>();
  const json = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const chatPath = (id: string) => `/api/chats/${encodeURIComponent(id)}`;
  return {
    loadImage: client.image,
    listWorks(query = {}) {
      const params = new URLSearchParams();
      if (query.query) params.set('q', query.query);
      if (query.tag) params.set('tag', query.tag);
      if (query.mode) params.set('mode', query.mode);
      if (query.offset) params.set('offset', String(query.offset));
      if (query.endings) params.set('endings', '1');
      return readPublic(`/api/discover/works?${params}`);
    },
    getWork: (id) => readPublic(`/api/works/${encodeURIComponent(id)}`),
    getRanking: () => readPublic('/api/discover/ranking'),
    listChats: (query = {}) =>
      read(
        `/api/chats?${new URLSearchParams(
          Object.entries(query)
            .filter(([, value]) => value !== undefined)
            .map(([key, value]) => [key, String(value)]),
        )}`,
      ),
    listFolders: () => read('/api/me/chat-folders'),
    saveFolder: (name, id) =>
      read(
        `/api/me/chat-folders${id ? `/${encodeURIComponent(id)}` : ''}`,
        json(id ? 'PATCH' : 'POST', { name }),
      ),
    deleteFolder: async (id) => {
      await read(`/api/me/chat-folders/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    updateChat: (id, input) => read(chatPath(id), json('PATCH', input)),
    deleteChat: async (id) => {
      await read(chatPath(id), { method: 'DELETE' });
    },
    listFavorites: (offset = 0) => read(`/api/me/favorites?offset=${offset}`),
    getFavorite: (id) => read(`/api/me/favorites/${encodeURIComponent(id)}`),
    setFavorite: (id, saved) =>
      read(`/api/me/favorites/${encodeURIComponent(id)}`, json('PUT', { saved })),
    listComments: (workId, offset = 0) =>
      read(`/api/works/${encodeURIComponent(workId)}/comments?offset=${offset}`),
    addComment: (workId, body) =>
      read(`/api/works/${encodeURIComponent(workId)}/comments`, json('POST', { body })),
    removeComment: async (workId, commentId) => {
      await read(
        `/api/works/${encodeURIComponent(workId)}/comments/${encodeURIComponent(commentId)}`,
        { method: 'DELETE' },
      );
    },
    listNotifications: () => read('/api/me/notifications'),
    readNotifications: async () => {
      await read('/api/me/notifications/read', json('POST', {}));
    },
    getEndings: (workId) => {
      let pending = endings.get(workId);
      if (!pending) {
        pending = read<EndingCollection>(
          `/api/works/${encodeURIComponent(workId)}/endings`,
        ).finally(() => endings.delete(workId));
        endings.set(workId, pending);
      }
      return pending;
    },
    listPersonas: () => read('/api/me/personas'),
    getModels: () => read('/api/models'),
    getBalance: () => read('/api/me/credits'),
    deleteAccount: () => read('/api/me', json('DELETE', { confirm: '탈퇴' })),
    startChat: async (input) =>
      (await read<{ chat: ChatDto }>('/api/chats', json('POST', input))).chat,
    getChat: (id) => read(`${chatPath(id)}/view`),
    saveMemo: async (id, memo) => {
      await read(`${chatPath(id)}/memo`, json('PUT', { memo }));
    },
    listMemories: (id) => read(`${chatPath(id)}/memories`),
    editMemory: (id, memoryId, content) =>
      read(`${chatPath(id)}/memories/${encodeURIComponent(memoryId)}`, json('PATCH', { content })),
    deleteMemory: async (id, memoryId) => {
      await read(`${chatPath(id)}/memories/${encodeURIComponent(memoryId)}`, { method: 'DELETE' });
    },
    suggestReplies: (id) => read(`${chatPath(id)}/suggestions`, json('POST', {})),
    editMessage: async (id, messageId, content) => {
      await read(
        `${chatPath(id)}/messages/${encodeURIComponent(messageId)}`,
        json('PATCH', { content }),
      );
      return read(`${chatPath(id)}/view`);
    },
    deleteMessage: async (id, messageId) => {
      await read(`${chatPath(id)}/messages/${encodeURIComponent(messageId)}`, { method: 'DELETE' });
      return read(`${chatPath(id)}/view`);
    },
    selectBranch: async (id, messageId) => {
      await read(`${chatPath(id)}/select`, json('POST', { messageId }));
      return read(`${chatPath(id)}/view`);
    },
    branchChat: async (id, messageId) => {
      const result = await read<{ chat: ChatDto }>(
        `${chatPath(id)}/branch`,
        json('POST', { messageId }),
      );
      return read(`${chatPath(result.chat.id)}/view`);
    },
    streamTurn: client.streamTurn,
    stopTurn: async (id, turnId) => {
      await read(`${chatPath(id)}/turns/${encodeURIComponent(turnId)}`, { method: 'DELETE' });
    },
  };
}
