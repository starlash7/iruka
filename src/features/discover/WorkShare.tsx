import { t } from '../../shared/language';
import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { Button } from '../../ui';
/** Shares the work link: the system share sheet where available, otherwise copies it. */
export function WorkShare({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href.split('?')[0];
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* dismissed */
    }
  }
  return (
    <Button variant="secondary" size="sm" onClick={() => void share()}>
      {copied ? <Check size={16} /> : <Share2 size={16} />}
      {copied ? t('링크 복사됨') : t('공유')}
    </Button>
  );
}
