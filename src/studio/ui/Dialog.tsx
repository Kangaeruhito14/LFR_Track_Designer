/** A modal window. The browser's own dialog element handles focus, Escape and what is behind it. */
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { openDialog } from '../state/store';
import { IconButton } from './controls';

export const closeDialog = (): void => openDialog(null);

export function Dialog({ title, about, size = 'medium', footer, children, onClose = closeDialog, plain }: {
  title: string; about?: ReactNode; size?: 'small' | 'medium' | 'large' | 'full'; footer?: ReactNode; children: ReactNode; onClose?: () => void; plain?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedOutside = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Otherwise the browser would begin at the Close button.
    (dialog?.querySelector<HTMLElement>('[data-first]') ?? dialog?.querySelector('h2'))?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref} className={`dialog dialog-${size}`} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onPointerDown={(e) => { pressedOutside.current = e.target === ref.current; }}
      onClick={(e) => { if (e.target === ref.current && pressedOutside.current) onClose(); }}
      // Keys pressed in here are not shortcuts for the board.
      onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
    >
      <div className="dialog-box">
        {plain ? <h2 id={titleId} className="visually-hidden" tabIndex={-1}>{title}</h2> : (
          <header className="dialog-head">
            <div>
              <h2 id={titleId} tabIndex={-1}>{title}</h2>
              {about && <p>{about}</p>}
            </div>
            <IconButton icon="close" label="Close" onClick={onClose} tip="left" />
          </header>
        )}
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}
