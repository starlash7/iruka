import { t } from '../shared/language';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

export function Modal({
  open,
  title,
  children,
  onClose,
  initialFocus,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  initialFocus?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      if (initialFocus)
        dialog.querySelector<HTMLElement>(initialFocus)?.focus({ preventScroll: true });
    }
    if (!open && dialog.open) dialog.close();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open, initialFocus]);
  return (
    <dialog
      className="ui-modal"
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="ui-modal-header">
        <h2 id={titleId}>{title}</h2>
        <Button
          variant="ghost"
          className="ui-modal-close"
          aria-label={t('닫기')}
          title={t('닫기')}
          onClick={onClose}
        >
          <X size={20} aria-hidden="true" />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
