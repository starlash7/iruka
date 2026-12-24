import { language, switchLanguage } from '../shared/language';

/** Named in the language it leads to, so a reader who cannot read this screen still finds it. */
export function LanguageSwitch() {
  const next = language() === 'ko' ? 'en' : 'ko';
  return (
    <button type="button" lang={next} onClick={() => switchLanguage(next)}>
      {next === 'en' ? 'English' : '한국어'}
    </button>
  );
}
