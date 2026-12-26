import { t } from '../shared/language';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from './icons';
import { Button } from './Button';

/** A window over the page: in the middle on a computer, up from the bottom on a phone. `ask` is for a question, which stays in the middle and is only left by answering. */
export function Modal({
  open,
  title,
  children,
  onClose,
  initialFocus,
  ask = false,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  initialFocus?: string;
  ask?: boolean;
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
      className={`ui-modal${ask ? ' ui-modal--ask' : ''}`}
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Pressing beside it closes it, unless something written there would be lost.
        const dialog = event.currentTarget;
        if (ask || event.target !== dialog || dialog.querySelector('input, textarea')) return;
        const box = dialog.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          onClose();
      }}
    >
      <div className="ui-modal-header">
        <h2 id={titleId}>{title}</h2>
        {!ask && (
          <Button
            variant="ghost"
            icon
            size="sm"
            aria-label={t('닫기')}
            title={t('닫기')}
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </Button>
        )}
      </div>
      {children}
    </dialog>
  );
}
