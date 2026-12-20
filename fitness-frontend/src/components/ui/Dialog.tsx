import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Selector of the element to focus on open (defaults to first focusable in body) */
  initialFocus?: string;
}

/**
 * Modal built on native <dialog>.showModal(): the browser makes the page inert,
 * traps focus and handles Escape. We move focus inside on open and return it to
 * the trigger on close.
 */
export function Dialog({ open, onClose, title, description, children, footer, wide, initialFocus }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      triggerRef.current = document.activeElement as HTMLElement | null;
      dlg.showModal();
      const target =
        (initialFocus && dlg.querySelector<HTMLElement>(initialFocus)) ||
        dlg.querySelector<HTMLElement>('.dialog__body input, .dialog__body select, .dialog__body textarea') ||
        dlg.querySelector<HTMLElement>('.dialog__footer .btn:not(.btn--primary):not(.btn--danger)') ||
        dlg.querySelector<HTMLElement>('.dialog__close');
      target?.focus();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, initialFocus]);

  useEffect(() => {
    if (!open && triggerRef.current) {
      const t = triggerRef.current;
      triggerRef.current = null;
      if (document.contains(t)) t.focus();
    }
  }, [open]);

  useEffect(() => {
    const dlg = ref.current;
    const trigger = triggerRef;
    return () => {
      if (dlg?.open) {
        dlg.close();
        // unmounted while open: still hand focus back to the trigger
        const t = trigger.current;
        if (t && document.contains(t)) requestAnimationFrame(() => t.focus());
      }
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog${wide ? ' dialog--wide' : ''}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        // click on the backdrop (the dialog element itself, outside the content box)
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="dialog__inner">
          <div className="dialog__header">
            <div>
              <h2 id={titleId} className="dialog__title">
                {title}
              </h2>
              {description && (
                <p id={descId} className="dialog__desc">
                  {description}
                </p>
              )}
            </div>
            <Button variant="ghost" size="sm" icon="x" className="dialog__close" aria-label="Закрити вікно" onClick={onClose} />
          </div>
          {children && <div className="dialog__body">{children}</div>}
          {footer && <div className="dialog__footer">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => Promise<unknown> | void;
  onClose: () => void;
  /** Dismiss button. Not «Скасувати»: next to «Скасувати абонемент» it reads as the same action. */
  dismissLabel?: string;
}

/** Confirmation for destructive actions: title names action + object, buttons are verb + object. */
export function ConfirmDialog({ open, title, message, confirmLabel, tone = 'danger', onConfirm, onClose, dismissLabel = 'Залишити без змін' }: ConfirmProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  async function handle() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося виконати дію.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button onClick={onClose}>{dismissLabel}</Button>
          <Button variant={tone} loading={busy} onClick={handle}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="form">
        <div className="muted">{message}</div>
        {error && (
          <p role="alert" className="form-alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
