import { t } from '../../shared/language';
import { ChevronDown } from '../../ui/icons';
import type { StoryStat, StoryStep } from '../../shared/episodes';
export function parseStatus(text: string) {
  const lines = text
    .split(/\n|\s+·\s+|\s*\|\s*/)
    .map((line) => line.trim())
    .filter(Boolean);
  const entries = lines.map((line) => {
    const match = /^([^:：]{1,40})[:：]\s*(.{1,300})$/u.exec(line);
    return match ? { label: match[1].trim(), value: match[2].trim() } : null;
  });
  return entries.length && entries.every(Boolean)
    ? (entries as Array<{ label: string; value: string }>)
    : null;
}
type Gauge = StoryStat & { value: number };
/** Where the story stands after a reply. The newest one lies open; the ones before it fold into a line. */
export function StatusPanel({
  text = '',
  open = false,
  story,
  gauges = [],
}: {
  text?: string;
  open?: boolean;
  story?: StoryStep | null;
  /** The story's points as they stand after this reply. */
  gauges?: Gauge[];
}) {
  const change = (id: string) => story?.stats?.[id] ?? 0,
    signed = (value: number) => (value > 0 ? `+${value}` : `${value}`),
    moved = gauges.filter((gauge) => change(gauge.id));
  if (!text.trim() && !moved.length) return null;
  // A point the author also writes into the status text is drawn once, as a gauge.
  const entries = parseStatus(text)?.filter(
    (entry) => !gauges.some((gauge) => gauge.label === entry.label),
  );
  const board = (
    <>
      {!entries && text.trim() && <p>{text}</p>}
      {!!entries?.length && (
        <dl>
          {entries.map((entry, index) => (
            <div key={index} className={entry.value.length > 24 ? 'is-long' : undefined}>
              <dt>{entry.label}</dt>
              <dd>{entry.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {!!gauges.length && (
        <dl>
          {gauges.map(({ id, label, value, min, max }) => (
            <div key={id} className="chat-gauge">
              <dt>{label}</dt>
              <dd>
                {value}
                <small>/{max}</small>
                {!!change(id) && (
                  <b className={change(id) > 0 ? 'is-up' : ''}>{signed(change(id))}</b>
                )}
              </dd>
              <i aria-hidden="true">
                <em style={{ width: `${((value - min) / Math.max(1, max - min)) * 100}%` }} />
              </i>
            </div>
          ))}
        </dl>
      )}
    </>
  );
  if (open)
    return (
      <section className="chat-status is-open" aria-label={t('상태창')}>
        {board}
      </section>
    );
  return (
    <details className="chat-status">
      <summary aria-label={t('상태창')}>
        <span>
          {[
            ...(entries ? entries.map((entry) => entry.value) : [text]),
            ...moved.map((gauge) => `${gauge.label} ${signed(change(gauge.id))}`),
          ].join(' · ')}
        </span>
        <ChevronDown className="chat-status-chevron" size={14} aria-hidden="true" />
      </summary>
      {board}
    </details>
  );
}
