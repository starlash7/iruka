import { t } from '../shared/language';
import { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

/** Asks once more before something that cannot be taken back. Stays open with the reason when it fails: thrown here, or `false` when the caller shows its own `failure`. */
export function Confirm({
  title,
  children,
  action,
  busyAction,
  onConfirm,
  onClose,
  waiting = false,
  failure = '',
}: {
  title: string;
  children: ReactNode;
  action: string;
  busyAction: string;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
  waiting?: boolean;
  failure?: string;
}) {
  const [asked, setBusy] = useState(false),
    [reason, setError] = useState(''),
    busy = asked || waiting,
    error = reason || failure;
  async function confirm() {
    setBusy(true);
    setError('');
    try {
      if ((await onConfirm()) !== false) return onClose();
      setBusy(false);
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      ask
      title={title}
      initialFocus=".ui-confirm button"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="ui-confirm">
        <p>{children}</p>
        {error && <p role="alert">{error}</p>}
        <div>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t('취소')}
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void confirm()}>
            {busy ? busyAction : action}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
