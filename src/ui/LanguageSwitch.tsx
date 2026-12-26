import { Globe } from 'lucide-react';
import { language, switchLanguage } from '../shared/language';

/** Named in the language it leads to, so a reader who cannot read this screen still finds it. */
export function LanguageSwitch() {
  const next = language() === 'ko' ? 'en' : 'ko',
    code = next.toUpperCase(),
    label = `${next === 'en' ? 'English' : '한국어'} (${code})`;
  return (
    <button
      type="button"
      className="language-switch"
      lang={next}
      aria-label={label}
      title={label}
      onClick={() => switchLanguage(next)}
    >
      <Globe size={18} aria-hidden="true" />
      {code}
    </button>
  );
}
