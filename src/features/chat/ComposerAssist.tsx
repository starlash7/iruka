import { t } from '../../shared/language';
import { Fragment, useEffect, useState } from 'react';
import { Lightbulb } from '../../ui/icons';
import { Button } from '../../ui';
import type { ReaderApi } from '../discover/readerApi';
import { lineSpans } from './passages';
type Suggestions = { items: string[]; loading: boolean; error: string; request: () => void };
/** Reply ideas for the latest assistant message; cleared whenever the active message changes. */
export function useReplySuggestions(
  api: ReaderApi,
  chatId: string,
  modelId: string | null,
  activeMessageId: string | null,
): Suggestions {
  const [state, setState] = useState({ items: [] as string[], loading: false, error: '' });
  useEffect(() => setState({ items: [], loading: false, error: '' }), [activeMessageId]);
  async function request() {
    if (!modelId) return;
    setState({ items: [], loading: true, error: '' });
    try {
      setState({ items: await api.suggestReplies(chatId), loading: false, error: '' });
    } catch (error) {
      setState({
        items: [],
        loading: false,
        error: error instanceof Error ? error.message : t('추천 답변을 만들지 못했어요.'),
      });
    }
  }
  return { ...state, request: () => void request() };
}
/** A reply to pick, without the marks: an action reads as one, not as words with stars around them. */
export function ReplyIdea({ text }: { text: string }) {
  return lineSpans(text).map((span, index) =>
    span.kind === 'told' ? (
      <em key={index}>{span.text}</em>
    ) : (
      <Fragment key={index}>{span.text}</Fragment>
    ),
  );
}
export function SuggestionChips({
  suggestions,
  disabled,
  onPick,
}: {
  suggestions: Suggestions;
  disabled: boolean;
  onPick: (text: string) => void;
}) {
  if (!suggestions.items.length && !suggestions.error) return null;
  return (
    <div className="reader-chips chat-suggestions" aria-label={t('추천 답변')}>
      {suggestions.items.map((item) => (
        <button key={item} type="button" disabled={disabled} onClick={() => onPick(item)}>
          <ReplyIdea text={item} />
        </button>
      ))}
      {suggestions.error && <p role="alert">{suggestions.error}</p>}
    </div>
  );
}
/** 상황 묘사 wraps an action in *…* (story narration markup); 추천 답변 asks the chosen model for reply ideas. */
export function AssistButtons({
  suggestions,
  canSuggest,
  disabled,
  onNarration,
}: {
  suggestions: Suggestions;
  canSuggest: boolean;
  disabled: boolean;
  onNarration: () => void;
}) {
  return (
    <>
      <Button
        variant="ghost"
        icon
        size="sm"
        className="chat-assist chat-assist--narration"
        aria-label={t('상황 묘사')}
        title={t('행동·상황을 *로 감싸 지문으로 써요')}
        disabled={disabled}
        onClick={onNarration}
      >
        *
      </Button>
      <Button
        variant="ghost"
        icon
        size="sm"
        className="chat-assist"
        aria-label={suggestions.loading ? t('추천 답변 만드는 중') : t('추천 답변')}
        title={t('추천 답변')}
        aria-busy={suggestions.loading}
        disabled={disabled || !canSuggest || suggestions.loading}
        onClick={suggestions.request}
      >
        <Lightbulb size={20} />
      </Button>
    </>
  );
}
