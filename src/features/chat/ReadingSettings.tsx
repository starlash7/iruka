import { t } from '../../shared/language';
import { useState, type CSSProperties } from 'react';
import { Button, Select } from '../../ui';
import { defaultReading, saveReading, type Reading } from './reading';
export function ReadingSettings({
  value,
  onChange,
}: {
  value: Reading;
  onChange: (value: Reading) => void;
}) {
  const [notice, setNotice] = useState('');
  function update(next: Reading) {
    onChange(next);
    try {
      setNotice(
        saveReading(window.localStorage, next)
          ? t('이 기기에 저장했어요.')
          : t('이 기기에 저장할 수 없어 이번 화면에만 적용해요.'),
      );
    } catch {
      setNotice(t('이 기기에 저장할 수 없어 이번 화면에만 적용해요.'));
    }
  }
  return (
    <details className="chat-reading" open>
      <summary>{t('읽기 설정')}</summary>
      <label className="ui-field">
        {t('글자 크기 · {fontSize}px', { fontSize: value.fontSize })}
        <input
          type="range"
          min="14"
          max="24"
          step="1"
          value={value.fontSize}
          style={{ '--filled': `${(value.fontSize - 14) * 10}%` } as CSSProperties}
          onChange={(event) => update({ ...value, fontSize: Number(event.target.value) })}
        />
      </label>
      <Select
        label={t('줄 간격')}
        options={[
          { value: '1.6', label: t('좁게') },
          { value: '1.85', label: t('기본') },
          { value: '2.1', label: t('넓게') },
        ]}
        value={String(value.lineHeight)}
        onChange={(lineHeight) => update({ ...value, lineHeight: Number(lineHeight) })}
      />
      <Button variant="ghost" onClick={() => update({ ...defaultReading })}>
        {t('기본값으로')}
      </Button>
      <p role="status">{notice}</p>
    </details>
  );
}
