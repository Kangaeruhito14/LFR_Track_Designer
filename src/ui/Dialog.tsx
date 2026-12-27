/** A modal window. The browser's own dialog element handles focus, Escape and what is behind it. */
import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { IconButton } from './Button';

export interface DialogProps {
  readonly title: string;
  readonly about?: ReactNode;
  readonly size?: 'small' | 'medium' | 'large' | 'full';
  readonly footer?: ReactNode;
  readonly children: ReactNode;
  readonly onClose: () => void;
  /** Leaves out the heading. It is still read out. */
  readonly plain?: boolean;
}

export function Dialog({ title, about, size = 'medium', footer, children, onClose, plain }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedOutside = useRef(false);

  // A layout effect ends while the window is still on the page. Only then can the browser give the focus back.
  useLayoutEffect(() => {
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
