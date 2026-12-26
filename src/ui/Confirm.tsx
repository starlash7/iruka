import { t } from '../shared/language';
import { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

/** Asks once more before something that cannot be taken back. Stays open with the reason when it fails. */
export function Confirm({
  title,
  children,
  action,
  busyAction,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  action: string;
  busyAction: string;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
      onClose();
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal
      open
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
          <Button disabled={busy} onClick={() => void confirm()}>
            {busy ? busyAction : action}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
