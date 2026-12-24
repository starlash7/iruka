import { locale, t } from '../../shared/language.ts';
/** Short Korean relative time: 방금, 5분 전, 3시간 전, 2일 전, then the date. */
export function timeAgo(iso: string, now = Date.now()) {
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (seconds < 60) return t('방금');
  if (seconds < 3600) return t('{value}분 전', { value: Math.floor(seconds / 60) });
  if (seconds < 86400) return t('{value}시간 전', { value: Math.floor(seconds / 3600) });
  if (seconds < 86400 * 7) return t('{value}일 전', { value: Math.floor(seconds / 86400) });
  return new Date(iso).toLocaleDateString(locale());
}
