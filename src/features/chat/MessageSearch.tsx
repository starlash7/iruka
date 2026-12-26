import { t } from '../../shared/language';
import { Button } from '../../ui';
import { ChevronDown } from '../../ui/icons';
export function MessageSearch({
  query,
  onQuery,
  index,
  count,
  onStep,
  onClose,
}: {
  query: string;
  onQuery: (value: string) => void;
  index: number;
  count: number;
  onStep: (step: number) => void;
  onClose: () => void;
}) {
  return (
    <section className="chat-search" aria-label={t('대화 검색')}>
      <label className="ui-field">
        {t('메시지 검색')}
        <input
          autoFocus
          type="search"
          value={query}
          maxLength={200}
          placeholder={t('현재 대화에서 찾기')}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              onClose();
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              onStep(event.shiftKey ? -1 : 1);
            }
          }}
        />
      </label>
      <div className="chat-search-tools">
        <span role="status">
          {query.trim()
            ? count
              ? t('{value} / {count}개 메시지', { value: index + 1, count })
              : t('검색 결과 없음')
            : t('현재 선택한 분기에서 검색해요.')}
        </span>
        <Button
          variant="ghost"
          icon
          disabled={!count}
          aria-label={t('이전 검색 결과')}
          onClick={() => onStep(-1)}
        >
          <ChevronDown size={20} className="chat-search-up" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          icon
          disabled={!count}
          aria-label={t('다음 검색 결과')}
          onClick={() => onStep(1)}
        >
          <ChevronDown size={20} aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('닫기')}
        </Button>
      </div>
    </section>
  );
}
