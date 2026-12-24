import { loadMemories } from './memory.ts';
import { recall } from './storyMemory.ts';
import { getPrivateTexts } from './privateSettings.ts';
import type {
  ChatServiceDependencies,
  StreamService,
  CreateChatService,
} from '../core/interfaces.ts';
import { ApiError, toApiError } from '../core/errors.ts';
import { requireText, requireId } from '../core/http.ts';
import { requireChatDatabase } from './database.ts';
import { claimTurn, settleTurn, type EventPayload } from './turnLifecycle.ts';
import { loadVersion } from './repository.ts';
import {
  assemblePrompt,
  asksForPoints,
  getEpilogues,
  maxEpisodeReplies,
  type EpisodeTurn,
} from './promptAssembler.ts';
import { dropPlanning, getShownCounts, postprocessOutput, type ChatAsset } from './postprocess.ts';
import { requireSafeText, type SafetyService } from './safety.ts';
import { generateOutput } from './generate.ts';
import { getPresentations, toStorySteps } from './presentations.ts';
import { storyState, pickEnding, type StoryStep } from '../../src/shared/episodes.ts';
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
export function createChatService(
  { db, model, credits }: ChatServiceDependencies,
  options: ChatOptions = {},
): StreamService {
  requireChatDatabase(db);
  return {
    async *streamTurn(input) {
      requireText(input.body.content, 8000);
      requireText(input.body.model, 50);
      if (input.body.parentMessageId !== null) requireId(input.body.parentMessageId);
      const policy = options.models?.[input.body.model];
      if (!policy || !options.safety)
        throw new ApiError('SERVICE_UNAVAILABLE', '모델과 안전 정책을 준비 중이에요.');
      const leaseMs = options.leaseMilliseconds ?? 90000,
        generationMs = options.generationMilliseconds ?? 60000;
      if (
        !Number.isSafeInteger(policy.reservedCredits) ||
        policy.reservedCredits <= 0 ||
        !Number.isSafeInteger(policy.maxContextTokens) ||
        policy.maxContextTokens <= 0 ||
        !Number.isSafeInteger(policy.maxOutputCharacters) ||
        policy.maxOutputCharacters <= 0 ||
        generationMs <= 0 ||
        leaseMs <= generationMs
      )
        throw new ApiError('SERVICE_UNAVAILABLE', '모델 정책을 확인해 주세요.');
      await requireSafeText(options.safety, input.body.content, 'input');
      input.signal.throwIfAborted();
      const claim = await claimTurn(db, credits, input, policy.reservedCredits, leaseMs);
      let sequence = 0,
        settled = claim.state === 'replay';
      const emit = (event: EventPayload) => ({
        ...event,
        requestId: input.requestId,
        sequence: sequence++,
      });
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new AbortController(),
        signal = AbortSignal.any([input.signal, deadline.signal]);
      try {
        yield emit({ type: 'ready', turnId: claim.turnId });
        if (claim.state === 'replay') {
          for (const event of claim.response as EventPayload[]) yield emit(event);
          return;
        }
        timer = setTimeout(
          () => deadline.abort(new DOMException('Generation timed out', 'TimeoutError')),
          generationMs,
        );
        let events: EventPayload[];
        try {
          const version = await loadVersion(db, input.chatId),
            assets = (await options.assets?.(claim.chat.workVersionId)) ?? [];
          const path = claim.path,
            reuseUser = path.at(-1)?.role === 'user';
          const presentations = await getPresentations(
            db,
            path.map((m) => m.id),
          );
          // Status windows are stored apart from the text. The model gets its own back, or it forgets the time and stops writing them.
          const history = (reuseUser ? path.slice(0, -1) : path).map((m) => ({
            role: m.role,
            content: [
              m.content,
              ...(presentations.find((p) => p.messageId === m.id)?.statuses ?? []).map(
                (status) => `\`\`\`status\n${status}\n\`\`\``,
              ),
            ].join('\n\n'),
          }));
          const { pinned, notes } = await loadMemories(db, input.chatId, path);
          const episodes = version.snapshot.episodes ?? [],
            storyStats = version.snapshot.stats ?? [];
          const steps = episodes.length || storyStats.length ? toStorySteps(presentations) : [];
          let state = storyState(episodes, steps, storyStats);
          // A decision point is answered by sending one option's label as the message (regeneration keeps it).
          const option = state.awaiting?.choice?.options.find(
            (o) => o.label.trim() === input.body.content.trim(),
          );
          const choice =
            option && state.awaiting ? { episodeId: state.awaiting.id, optionId: option.id } : null;
          if (choice) state = storyState(episodes, [...steps, { choice }], storyStats);
          const active = state.awaiting ? null : state.current;
          const endings = version.config.endings ?? [];
          // With ending rules, or a single ending after the last episode, the server decides the ending; model markers are ignored.
          const ruled =
            endings.some((e) => e.rule) || (episodes.length > 0 && endings.length === 1);
          /** The counts after a reply that records this step, whether it finishes the story, and the ending the server then shows. */
          const settle = (step: StoryStep) => {
            const after = storyState(episodes, [...steps, { ...step, choice }], storyStats),
              finished = after.finished && !state.finished;
            return {
              finished,
              stats: after.stats,
              ending: finished && ruled ? pickEnding(endings, after) : null,
            };
          };
          // Replies since the story last advanced, so a stalled episode is wrapped up instead of looping.
          let turns = 0;
          for (
            let i = steps.length - 1;
            i >= 0 && !(steps[i].episodes?.length || steps[i].choice);
            i--
          )
            turns++;
          let episode: EpisodeTurn | null = null;
          if (active) {
            const close = settle({ episodes: [active.id] });
            episode = {
              id: active.id,
              number: state.index + 1,
              total: state.total,
              title: active.title,
              goal: active.goal,
              direction:
                version.config.episodeGuides?.find((g) => g.episodeId === active.id)?.direction ??
                '',
              opens: !!choice || (!turns && !steps.at(-1)?.choice),
              left: choice ? maxEpisodeReplies : Math.max(0, maxEpisodeReplies - 1 - turns),
              decision: active.choice?.options.length
                ? {
                    prompt: active.choice.prompt,
                    options: active.choice.options.map((o) => o.label),
                  }
                : null,
              finale: close.finished
                ? {
                    ending: close.ending?.id ?? null,
                    raised: storyStats.flatMap(({ id: stat }) => {
                      const next = settle({ episodes: [active.id], stats: { [stat]: 1 } }).ending;
                      return next && next.id !== close.ending?.id
                        ? [{ stat, ending: next.id }]
                        : [];
                    }),
                  }
                : null,
            };
          }
          const reached = state.finished && ruled ? pickEnding(endings, state) : null;
          // The server's own record of the way here. It stays when the messages themselves no longer fit.
          const soFar = state.completed.flatMap((done) => {
            const past = episodes.find((e) => e.id === done);
            if (!past) return [];
            const picked = past.choice?.options.find((o) =>
              state.choices.some((c) => c.episodeId === done && c.optionId === o.id),
            );
            return [{ episode: past.title, ...(picked ? { readerChose: picked.label } : {}) }];
          });
          const story =
            episodes.length || storyStats.length
              ? {
                  stats: storyStats.map((s) => ({
                    id: s.id,
                    label: s.label,
                    value: state.stats[s.id],
                    min: s.min,
                    max: s.max,
                    marker: `{{stat:${s.id}+1}} / {{stat:${s.id}-1}}`,
                  })),
                  ...(soFar.length ? { soFar } : {}),
                  ...(choice ? { readerChose: option!.label } : {}),
                  ...(state.awaiting
                    ? {
                        decisionPending: {
                          prompt: state.awaiting.choice!.prompt,
                          options: state.awaiting.choice!.options.map((o) => o.label),
                          rule: 'Do not advance the plot; keep the scene at this decision.',
                        },
                      }
                    : {}),
                  // The card is not a message, so a reader who keeps talking after it needs the model to know what it said.
                  ...(state.finished
                    ? {
                        finished: true,
                        ...(reached
                          ? { ending: { title: reached.title, text: reached.text } }
                          : {}),
                      }
                    : {}),
                }
              : undefined;
          const prompt = assemblePrompt({
            episode,
            story,
            ...version,
            openingId: claim.openingId,
            persona: claim.chat.personaSnapshot,
            memories: pinned.map((m) => m.content),
            recalled: recall(notes, [
              ...history.slice(-2).map((m) => m.content),
              input.body.content,
            ]),
            history,
            content: input.body.content,
            maxTokens: policy.maxContextTokens,
            assets,
            style: policy.style,
          });
          const generate = () =>
              generateOutput(
                model,
                prompt.messages,
                signal,
                policy.maxOutputCharacters,
                input.body.model,
              ),
            finale = episode?.finale;
          let output = await generate();
          // Without its closing line, the last reply of a story is mostly the model explaining why it will not write it. Nobody can answer that, so ask once more.
          if (finale && episode?.left === 0 && !output.text.includes(`{{episode:${episode.id}}}`))
            output = await generate();
          // Nor does a reply that only plans the scene.
          else if (output.text.trim() && !dropPlanning(output.text).trim())
            output = await generate();
          const privateTexts = getPrivateTexts(version.config, version.snapshot);
          await requireSafeText(options.safety, output.text, 'output', privateTexts);
          const processed = postprocessOutput(output.text, {
            said: input.body.content,
            assets,
            statusTemplate: version.config.statusTemplate,
            endings: version.config.endings,
            episode,
            stats: storyStats,
            epilogues: getEpilogues(finale, endings),
            personaName: claim.chat.personaSnapshot?.name,
            characterName: version.snapshot.characters?.[0]?.name,
          });
          const demanded = asksForPoints(input.body.content);
          if (demanded)
            for (const { id } of storyStats)
              if (processed.stats[id] > 0) delete processed.stats[id];
          // A scene that leads into the ending one more point would bring has earned that point, even when the model forgets to mark it.
          const earned = finale?.raised.find((item) => item.ending === processed.epilogue);
          if (earned) processed.stats[earned.stat] ??= 1;
          // So has one that a status window shows, because that is the count the reader sees. A scene that has led into its ending stays with it.
          if (!demanded && (!processed.epilogue || processed.epilogue !== finale?.ending)) {
            const { stats: counted } = settle({ stats: processed.stats }),
              shown = getShownCounts(processed.statuses);
            for (const { id, label } of storyStats) {
              const ahead = (shown.get(label.trim()) ?? 0) - counted[id];
              if (ahead > 0) processed.stats[id] = (processed.stats[id] ?? 0) + Math.min(3, ahead);
            }
          }
          // The reply that answers a decision opens the chosen route; it never closes that route at once.
          if (choice) processed.episodes.length = 0;
          // Nor does a point that changes the ending: the next reply gets to lead into the new one.
          if (
            episode?.left &&
            episode.finale?.ending &&
            settle({ episodes: [episode.id], stats: processed.stats }).ending?.id !==
              episode.finale.ending
          )
            processed.episodes.length = 0;
          // Safety net for models that skip the marker: the episode's last reply closes it.
          if (episode?.left === 0 && !processed.episodes.length)
            processed.episodes.push({ episodeId: episode.id, title: episode.title });
          await requireSafeText(options.safety, JSON.stringify(processed), 'output', privateTexts);
          if (
            !processed.text &&
            !processed.images.length &&
            !processed.statuses.length &&
            !processed.endings.length &&
            !processed.episodes.length &&
            !Object.keys(processed.stats).length
          )
            throw new ApiError('INVALID_REQUEST', '빈 응답을 받았어요.');
          const actualCredits = policy.actualCredits(output.usage);
          if (
            !Number.isSafeInteger(actualCredits) ||
            actualCredits < 0 ||
            actualCredits > policy.reservedCredits
          )
            throw Error('Invalid credit policy result');
          events = [];
          for (const text of processed.text.match(/[\s\S]{1,256}/gu) ?? [])
            events.push({ type: 'delta', text });
          for (const image of processed.images) events.push({ type: 'image', ...image });
          for (const status of processed.statuses) events.push({ type: 'status', status });
          const { ending } = settle({
            episodes: processed.episodes.map((e) => e.episodeId),
            stats: processed.stats,
          });
          for (const item of ruled
            ? ending
              ? [{ endingId: ending.id, title: ending.title }]
              : []
            : processed.endings)
            events.push({ type: 'ending', ...item });
          for (const item of processed.episodes) events.push({ type: 'episode', ...item });
          if (choice || Object.keys(processed.stats).length)
            events.push({ type: 'story', choice, stats: processed.stats });
          events.push({ type: 'usage', ...output.usage, credits: actualCredits });
          events = await settleTurn(db, credits, {
            ...input,
            turnId: claim.turnId,
            status: 'succeeded',
            events,
            content: processed.text,
            parentId: input.body.parentMessageId,
            reuseUser,
            userContent: input.body.content,
            actualCredits,
            signal,
          });
        } catch (error) {
          const cancelled = input.signal.aborted;
          const safe = toApiError(error);
          events = await settleTurn(db, credits, {
            ...input,
            turnId: claim.turnId,
            status: cancelled ? 'aborted' : 'failed',
            events: cancelled
              ? [{ type: 'done', turnId: claim.turnId, status: 'cancelled', messageId: null }]
              : [{ type: 'error', code: safe.code, message: safe.message }],
          });
        }
        settled = true;
        if (timer) clearTimeout(timer);
        for (const event of events) yield emit(event);
      } finally {
        if (timer) clearTimeout(timer);
        deadline.abort();
        if (!settled)
          await settleTurn(db, credits, {
            ...input,
            turnId: claim.turnId,
            status: 'aborted',
            events: [{ type: 'done', turnId: claim.turnId, status: 'cancelled', messageId: null }],
          });
      }
    },
  };
}
// Compile-time check of the foundation factory signature; runtime policy is an optional extension.
const checkFactory: CreateChatService = createChatService;
void checkFactory;
