import { Globe } from './icons';
import { Select } from './Select';
import { language, switchLanguage, t } from '../shared/language';

/** Each language is named in itself, so a reader who cannot read this screen still finds theirs. */
const languages = [
  { value: 'ko', label: '한국어' },
  { value: 'en', label: 'English' },
] as const;
export function LanguageSwitch() {
  return (
    <div className="language-picker">
      <Select
        chip
        label={t('언어')}
        icon={<Globe size={18} aria-hidden="true" />}
        options={languages}
        value={language()}
        onChange={(next) => switchLanguage(next === 'en' ? 'en' : 'ko')}
      />
    </div>
  );
}
