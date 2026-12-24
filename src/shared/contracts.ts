import type { Episode, StoryStat, EndingRule } from './episodes.ts';
/** Platform-curated tag. Only designated official accounts may publish with it. */
export const officialTag = 'Iruka ONLY';
/** Wire contracts shared by browser and server. Dates are ISO-8601 strings. */
export interface UserDto {
  id: string;
  privyDid: string;
  displayName: string | null;
  createdAt: string;
}
export interface ProfileDto {
  nickname: string;
  bio: string;
  avatar: string | null;
}
export interface PersonaDto {
  id: string;
  userId: string;
  name: string;
  description: string;
  createdAt: string;
}
export interface PublicWorkDto {
  creatorName?: string;
  id: string;
  mode: 'character' | 'story';
  title: string;
  description: string;
  coverUrl: string | null;
  tags: string[];
  publishedVersionId: string | null;
  createdAt: string;
  /** Number of endings in the published version. Ending content stays private. */
  endingCount: number;
  /** Wide key art for banners: the published introduction or first opening image. */
  bannerUrl?: string;
  tagline?: string;
}
export interface PublicWorkDetailDto extends PublicWorkDto {
  snapshot: PublicWorkSnapshot | null;
}
/** Only an authenticated creator may receive this DTO. Never spread it into public responses. */
export interface PrivateWorkVersionDto {
  id: string;
  workId: string;
  version: number;
  systemPrompt: string;
  hiddenSettings: Record<string, unknown>;
  publicSnapshot: Partial<PublicWorkSnapshot>;
  createdAt: string;
}
export interface CreatorWorkDto {
  work: PublicWorkDto & { creatorId: string };
  versions: PrivateWorkVersionDto[];
}
/** One thing the story remembers: the reader's own memo (pinned) or a note kept from the scenes on this path. */
export interface StoryMemoryDto {
  id: string;
  kind: 'pinned' | 'relation' | 'promise' | 'fact' | 'event';
  about: string;
  content: string;
  anchorId: string | null;
  createdAt: string;
}
export interface ChatDto {
  id: string;
  userId: string;
  workId: string;
  workVersionId: string;
  personaSnapshot: { name: string; description: string } | null;
  activeMessageId: string | null;
  createdAt: string;
}
export interface MessageDto {
  id: string;
  chatId: string;
  parentMessageId: string | null;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}
export interface TurnRequest {
  content: string;
  parentMessageId: string | null;
  model: string;
}
export interface ApiEnvelope<T> {
  data: T;
  requestId: string;
}
export interface ApiErrorEnvelope {
  error: { code: string; message: string };
  requestId: string;
}
export type ChatEvent = { requestId: string; sequence: number } & (
  | { type: 'ready'; turnId: string }
  | { type: 'delta'; text: string }
  | { type: 'image'; url: string; alt: string }
  | { type: 'status'; status: string }
  | { type: 'ending'; endingId: string; title: string }
  | { type: 'episode'; episodeId: string; title: string }
  | {
      type: 'story';
      choice?: { episodeId: string; optionId: string } | null;
      stats?: Record<string, number>;
    }
  | { type: 'usage'; inputTokens: number; outputTokens: number; credits: number }
  | { type: 'done'; turnId: string; status: 'completed' | 'cancelled'; messageId: string | null }
  | { type: 'error'; code: string; message: string }
);
export interface CreditBalanceDto {
  available: number;
  reserved: number;
}
export interface CreditReservation {
  turnId: string;
  reserved: number;
  state: 'reserved' | 'completed' | 'released';
}

/** Public version content; character details and opening contexts live only in privateConfig. */
export interface PublicWorkSnapshot {
  gallery?: Array<{ id: string; title: string; imageUrl: string; introduction?: boolean }>;
  /** Resolved public opening references, never the complete private asset list. */
  images?: Array<{ code: string; label: string; url: string }>;
  tagline: string;
  playGuide: string;
  characters: Array<{ id: string; name: string; imageUrl: string | null; caption?: string }>;
  /** Ordered episodes (회차). Titles and goals are shown to readers; steering notes stay in privateConfig.episodeGuides. */
  episodes?: Episode[];
  /** Story stats readers see (신뢰도, 단서…); the model changes them only through approved markers. */
  stats?: StoryStat[];
  openings: Array<{
    id: string;
    title: string;
    prologue: string;
    firstMessage: string;
    imageUrl?: string | null;
    suggestedReplies: string[];
  }>;
}
export interface PrivateWorkConfig {
  systemPrompt: string;
  outputRules: string;
  statusTemplate: string;
  characterSettings: Array<{ characterId: string; description: string; speechStyle: string }>;
  examples: Array<{ user: string; assistant: string }>;
  openingContexts: Array<{ openingId: string; hiddenContext: string }>;
  lorebook: Array<{
    id: string;
    category: string;
    keywords: string[];
    content: string;
    hidden: boolean;
    priority: number;
    alwaysOn: boolean;
  }>;
  /** Up to three directions for suggested replies in a work without episodes; episodes carry their own. */
  suggestions?: string[];
  endings: Array<{
    id: string;
    title: string;
    condition: string;
    text: string;
    imageUrl: string | null;
    rule?: EndingRule;
  }>;
  /** Hidden per-episode steering: what happens and when the goal counts as reached. */
  episodeGuides?: Array<{
    episodeId: string;
    direction: string;
    /** Up to three directions, in order, for this episode's suggested replies. */ suggestions?: string[];
  }>;
}
/** Creation omits id; editing identifies an owned draft. Publishing is a separate operation. */
export interface WorkDraftInput {
  showCreator?: boolean;
  id?: string;
  mode: 'character' | 'story';
  title: string;
  description: string;
  coverUrl: string | null;
  tags: string[];
  publicSnapshot: PublicWorkSnapshot;
  privateConfig: PrivateWorkConfig;
}
export interface ChatFolderDto {
  id: string;
  name: string;
}
