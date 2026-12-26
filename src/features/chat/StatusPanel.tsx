import { t } from '../../shared/language';
import { ChevronDown } from '../../ui/icons';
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
export function StatusPanel({ text, open = false }: { text: string; open?: boolean }) {
  const entries = parseStatus(text);
  // Short key-value status (장소·시간…) reads as one line of chips; free text keeps a collapsible panel.
  if (entries && entries.length <= 4 && entries.every((entry) => entry.value.length <= 24))
    return (
      <dl className="chat-status-chips" aria-label={t('상태창')}>
        {entries.map((entry, index) => (
          <div key={index}>
            <dt>{entry.label}</dt>
            <dd>{entry.value}</dd>
          </div>
        ))}
      </dl>
    );
  return (
    <details className="chat-status" open={open || undefined}>
      <summary>
        {t('상태창')}
        <ChevronDown className="chat-status-chevron" size={16} aria-hidden="true" />
      </summary>
      {entries ? (
        <dl>
          {entries.map((entry, index) => (
            <div key={index}>
              <dt>{entry.label}</dt>
              <dd>{entry.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{text}</p>
      )}
    </details>
  );
}
