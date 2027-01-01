import { fromApi, t } from '../../shared/language.ts';
import type { StoryStep } from '../../shared/episodes';
import { useEffect, useRef, useState } from 'react';
import type { ChatEvent, TurnRequest } from '../../shared/contracts';
import type { ChatView, ReaderApi } from '../discover/readerApi';
import { getMessageBranch } from './messageTree';
import { ApiClientError } from '../../shared/apiClient';
import { createTurnRecovery } from './turnRecovery';
export interface StreamPreview {
  /** The line this answer is for: the server's copy of it arrives together with the finished answer. */
  said: string;
  text: string;
  images: { url: string; alt: string }[];
  status: string;
  ending: { id: string; title: string } | null;
  episode?: { id: string; title: string } | null;
  story?: StoryStep | null;
}
const emptyPreview = (said = ''): StreamPreview => ({
  said,
  text: '',
  images: [],
  status: '',
  ending: null,
});
export function useChatSession(api: ReaderApi, id: string) {
  const [view, setView] = useState<ChatView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(emptyPreview);
  const [notice, setNotice] = useState('');
  const controller = useRef<AbortController | null>(null);
  const turnId = useRef<string | null>(null);
  const stopAsked = useRef(false);
  const [stopping, setStopping] = useState(false);
  const mounted = useRef(true);
  const lock = useRef(false);
  const recovery = useRef(createTurnRecovery());
  const version = useRef(0);
  async function reload() {
    const current = ++version.current;
    setLoading(true);
    setError(null);
    try {
      const next = await api.getChat(id);
      getMessageBranch(next.messages, next.chat.activeMessageId);
      if (mounted.current && current === version.current) {
        setView(next);
        recovery.current.reconciled();
      }
    } catch (error) {
      if (mounted.current && current === version.current) setError(asError(error));
    } finally {
      if (mounted.current && current === version.current) setLoading(false);
    }
  }
  useEffect(() => {
    mounted.current = true;
    setView(null);
    recovery.current = createTurnRecovery();
    void reload();
    return () => {
      mounted.current = false;
      version.current++;
      controller.current?.abort();
    };
  }, [api, id]);
  async function mutate(action: () => Promise<ChatView>) {
    if (lock.current || recovery.current.locked) return false;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      getMessageBranch(next.messages, next.chat.activeMessageId);
      if (mounted.current) {
        setView(next);
        setPreview(emptyPreview());
      }
      return true;
    } catch (error) {
      if (mounted.current) setError(asError(error));
      return false;
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function send(body: TurnRequest, retry = false): Promise<boolean> {
    if (lock.current || (!retry && recovery.current.locked)) return false;
    lock.current = true;
    setBusy(true);
    setError(null);
    setNotice('');
    setPreview(emptyPreview(body.content));
    const current = recovery.current.begin(body, retry);
    const abort = new AbortController();
    controller.current = abort;
    turnId.current = null;
    stopAsked.current = false;
    let completed = false;
    try {
      for await (const event of api.streamTurn(id, current.body, {
        idempotencyKey: current.key,
        signal: abort.signal,
      })) {
        if (!mounted.current) break;
        if (event.type === 'ready') {
          turnId.current = event.turnId;
          if (stopAsked.current) askToStop();
        }
        if (event.type === 'error') {
          recovery.current.terminal();
          throw new Error(fromApi(event.message, t('요청을 처리하지 못했어요.')));
        }
        if (event.type === 'done') {
          completed = event.status === 'completed';
          setNotice(completed ? '' : t('응답을 중단했어요.'));
          recovery.current.terminal();
        } else setPreview((previous) => applyEvent(previous, event));
      }
      if (mounted.current) {
        const next = await api.getChat(id);
        getMessageBranch(next.messages, next.chat.activeMessageId);
        setView(next);
        recovery.current.reconciled();
        if (completed) setPreview(emptyPreview());
      }
    } catch (error) {
      if (error instanceof ApiClientError && [400, 401, 402, 403, 404].includes(error.status))
        recovery.current.rejected();
      if (mounted.current) {
        setError(asError(error));
        setNotice(
          !recovery.current.locked
            ? t('입력과 사용 가능한 모델을 확인해 주세요.')
            : recovery.current.needsRefresh
              ? t('최신 대화 기록을 다시 불러와 주세요.')
              : abort.signal.aborted
                ? t('중단 요청을 보냈어요. 서버 상태를 다시 확인해 주세요.')
                : t('응답이 확정되지 않았어요. 같은 요청으로 다시 확인할 수 있어요.'),
        );
      }
    } finally {
      controller.current = null;
      lock.current = false;
      if (mounted.current) {
        setBusy(false);
        setStopping(false);
      }
    }
    // The server confirmed the turn but the follow-up read failed: re-read the history instead of leaving the composer locked.
    if (
      completed &&
      mounted.current &&
      recovery.current.needsRefresh &&
      !recovery.current.attempt
    ) {
      setNotice('');
      setError(null);
      void reload();
    }
    return completed;
  }
  function askToStop() {
    const stream = controller.current;
    if (turnId.current) api.stopTurn(id, turnId.current).catch(() => stream?.abort());
  }
  /** Asks the server to stop, which ends the stream. Only hanging up would leave the reply running and its pearls spent,
   * so that is for a server that does not answer. */
  function stop() {
    const stream = controller.current;
    if (!stream || stopAsked.current) return;
    stopAsked.current = true;
    setStopping(true);
    askToStop();
    setTimeout(() => stream.abort(), 5000);
  }
  useEffect(() => {
    if (!view?.pendingTurn || busy) return;
    const timer = setTimeout(() => void reload(), 2000);
    return () => clearTimeout(timer);
  }, [view, busy]);
  return {
    view,
    loading,
    error,
    busy,
    preview,
    notice,
    reload,
    mutate,
    send,
    stop,
    stopping,
    retry: () =>
      recovery.current.attempt ? send(recovery.current.attempt.body, true) : Promise.resolve(false),
    canRetry: recovery.current.attempt !== null,
    needsRefresh: recovery.current.needsRefresh,
    locked: recovery.current.locked || !!view?.pendingTurn,
  };
}
function asError(value: unknown) {
  return value instanceof Error ? value : new Error(t('요청을 처리하지 못했어요.'));
}
function applyEvent(previous: StreamPreview, event: ChatEvent): StreamPreview {
  switch (event.type) {
    case 'delta':
      return { ...previous, text: previous.text + event.text };
    case 'image':
      return { ...previous, images: [...previous.images, { url: event.url, alt: event.alt }] };
    case 'status':
      return { ...previous, status: event.status };
    case 'ending':
      return { ...previous, ending: { id: event.endingId, title: event.title } };
    case 'episode':
      return { ...previous, episode: { id: event.episodeId, title: event.title } };
    case 'story':
      return { ...previous, story: { choice: event.choice ?? null, stats: event.stats ?? {} } };
    default:
      return previous;
  }
}
