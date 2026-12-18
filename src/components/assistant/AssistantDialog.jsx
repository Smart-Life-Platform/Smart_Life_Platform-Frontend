import { useEffect, useRef } from 'react';
import { UilTimes } from '@iconscout/react-unicons';

export default function AssistantDialog({
  title, onClose, onSubmit, confirmLabel, confirmDisabled = false, busy = false, error = '', children,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const target = dialogRef.current?.querySelector('input, textarea') || dialogRef.current?.querySelector('[data-cancel]');
    target?.focus();
    if (target?.select) target.select();
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return (
    <div
      className="assistant-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}
    >
      <form
        className="assistant-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={dialogRef}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && !confirmDisabled) onSubmit();
        }}
      >
        <header className="assistant-dialog-head">
          <h3>{title}</h3>
          <button type="button" className="assistant-dialog-close" aria-label="Close" onClick={onClose} disabled={busy}>
            <UilTimes size="14" />
          </button>
        </header>
        <div className="assistant-dialog-body">{children}</div>
        {error && <p className="assistant-dialog-error" role="alert">{error}</p>}
        <footer className="assistant-dialog-actions">
          <button type="button" className="assistant-dialog-cancel" data-cancel onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="assistant-dialog-confirm" disabled={busy || confirmDisabled}>
            {confirmLabel}
          </button>
        </footer>
      </form>
    </div>
  );
}
