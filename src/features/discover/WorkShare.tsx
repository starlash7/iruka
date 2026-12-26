import { t } from '../../shared/language';
import { Share } from '../../ui/icons';
import { Button, showSnackbar } from '../../ui';
/** Shares the work link: the system share sheet where available, otherwise copies it. */
export function WorkShare({ title }: { title: string }) {
  async function share() {
    const url = window.location.href.split('?')[0];
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      showSnackbar(t('링크 복사됨'));
    } catch {
      /* dismissed */
    }
  }
  return (
    <Button variant="secondary" size="sm" onClick={() => void share()}>
      <Share size={16} />
      {t('공유')}
    </Button>
  );
}
