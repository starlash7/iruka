import type {
  ChatServiceDependencies,
  CreateChatService,
  StreamService,
  StreamTurnInput,
} from '../core/interfaces.ts';
import { ApiError, logUnexpected, toApiError } from '../core/errors.ts';
import { requireId, requireText } from '../core/http.ts';
import { requireChatDatabase } from './database.ts';
import { check } from './engine/check.ts';
import { direct } from './engine/direct.ts';
import type { ChatAsset } from './engine/postprocess.ts';
import { understand } from './engine/understand.ts';
import { write } from './engine/write.ts';
import { generateOutput } from './generate.ts';
import { requireSafeText, type SafetyService } from './safety.ts';
import { claimTurn, settleTurn, type EventPayload } from './turnLifecycle.ts';

export interface ChatPolicy {
  maxContextTokens: number;
  maxOutputCharacters: number;
  reservedCredits: number;
  actualCredits(usage: { inputTokens: number; outputTokens: number }): number;
  /** Platform-owned writing style for this model (see server/models/stylePresets.ts). */
  style?: string;
}
export interface ChatOptions {
  safety?: SafetyService;
  models?: Readonly<Record<string, ChatPolicy>>;
  assets?: (workVersionId: string) => Promise<ChatAsset[]>;
  leaseMilliseconds?: number;
  generationMilliseconds?: number;
}
type Claim = Awaited<ReturnType<typeof claimTurn>>;

/** One turn of a chat: claims it, runs the story engine, settles pearls and the message together, then sends the result. */
export function createChatService(
  { db, model, credits }: ChatServiceDependencies,
  options: ChatOptions = {},
): StreamService {
  requireChatDatabase(db);
  /** Replies being written now. The proxy in front of the API does not pass on that a reader hung up, so stopping is a request of its own. */
  const running = new Map<string, { chatId: string; stop: AbortController }>();

  /** The story engine: understand, direct, let the model write, check. Throws when no scene can be shown. */
  async function takeTurn(
    input: StreamTurnInput,
    claim: Claim,
    { policy, safety }: ReturnType<typeof requirePolicy>,
    signal: AbortSignal,
  ): Promise<EventPayload[]> {
    const { chat, openingId, path, turnId } = claim,
      { content, model: modelId, parentMessageId } = input.body;
    const story = await understand(db, { chatId: input.chatId, path, said: content });
    const assets = (await options.assets?.(chat.workVersionId)) ?? [];
    const { episode, messages } = direct(story, {
      openingId,
      persona: chat.personaSnapshot,
      assets,
      maxTokens: policy.maxContextTokens,
      style: policy.style,
    });
    const draft = await write(
      () => generateOutput(model, messages, signal, policy.maxOutputCharacters, modelId),
      episode,
    );
    const { text, events } = await check(draft.text, story, episode, {
      safety,
      assets,
      personaName: chat.personaSnapshot?.name,
    });
    const actualCredits = policy.actualCredits(draft.usage);
    if (
      !Number.isSafeInteger(actualCredits) ||
      actualCredits < 0 ||
      actualCredits > policy.reservedCredits
    )
      throw Error('Invalid credit policy result');
    return settleTurn(db, credits, {
      ...input,
      turnId,
      status: 'succeeded',
      events: [...events, { type: 'usage', ...draft.usage, credits: actualCredits }],
      content: text,
      parentId: parentMessageId,
      reuseUser: path.at(-1)?.role === 'user',
      userContent: content,
      actualCredits,
      signal,
    });
  }

  /** Returns the held pearls and tells the reader why there is no reply. */
  function giveBack(
    input: StreamTurnInput,
    { turnId }: Claim,
    { cancelled, error }: { cancelled: boolean; error?: unknown },
  ) {
    if (!cancelled) logUnexpected(error, input.requestId);
    const { code, message } = toApiError(error);
    return settleTurn(db, credits, {
      ...input,
      turnId,
      status: cancelled ? 'aborted' : 'failed',
      events: cancelled
        ? [{ type: 'done', turnId, status: 'cancelled', messageId: null }]
        : [{ type: 'error', code, message }],
    });
  }

  return {
    stopTurn({ chatId, turnId }) {
      const turn = running.get(turnId);
      if (turn?.chatId !== chatId) return false;
      turn.stop.abort();
      return true;
    },
    async *streamTurn(input) {
      requireText(input.body.content, 8000);
      requireText(input.body.model, 50);
      if (input.body.parentMessageId !== null) requireId(input.body.parentMessageId);
      const rules = requirePolicy(options, input.body.model);
      await requireSafeText(rules.safety, input.body.content, 'input');
      input.signal.throwIfAborted();
      const claim = await claimTurn(
        db,
        credits,
        input,
        rules.policy.reservedCredits,
        rules.leaseMs,
      );
      let sequence = 0,
        settled = claim.state === 'replay';
      const emit = (event: EventPayload) => ({
        ...event,
        requestId: input.requestId,
        sequence: sequence++,
      });
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new AbortController(),
        stop = new AbortController(),
        left = AbortSignal.any([input.signal, stop.signal]),
        signal = AbortSignal.any([left, deadline.signal]);
      if (!settled) running.set(claim.turnId, { chatId: input.chatId, stop });
      try {
        yield emit({ type: 'ready', turnId: claim.turnId });
        if (claim.state === 'replay') {
          for (const event of claim.response as EventPayload[]) yield emit(event);
          return;
        }
        timer = setTimeout(
          () => deadline.abort(new DOMException('Generation timed out', 'TimeoutError')),
          rules.generationMs,
        );
        let events: EventPayload[];
        try {
          events = await takeTurn(input, claim, rules, signal);
        } catch (error) {
          events = await giveBack(input, claim, { cancelled: left.aborted, error });
        }
        settled = true;
        clearTimeout(timer);
        for (const event of events) yield emit(event);
      } finally {
        clearTimeout(timer);
        running.delete(claim.turnId);
        deadline.abort();
        if (!settled) await giveBack(input, claim, { cancelled: true });
      }
    },
  };
}

/** Refuses to start a turn without a known model, a safety policy and sound limits. */
function requirePolicy(options: ChatOptions, modelId: string) {
  const policy = options.models?.[modelId],
    {
      safety,
      leaseMilliseconds: leaseMs = 90000,
      generationMilliseconds: generationMs = 60000,
    } = options;
  if (!policy || !safety)
    throw new ApiError('SERVICE_UNAVAILABLE', '모델과 안전 정책을 준비 중이에요.');
  const limits = [policy.reservedCredits, policy.maxContextTokens, policy.maxOutputCharacters];
  if (
    limits.some((limit) => !Number.isSafeInteger(limit) || limit <= 0) ||
    generationMs <= 0 ||
    leaseMs <= generationMs
  )
    throw new ApiError('SERVICE_UNAVAILABLE', '모델 정책을 확인해 주세요.');
  return { policy, safety, leaseMs, generationMs };
}

// Compile-time check of the foundation factory signature; runtime policy is an optional extension.
const checkFactory: CreateChatService = createChatService;
void checkFactory;
