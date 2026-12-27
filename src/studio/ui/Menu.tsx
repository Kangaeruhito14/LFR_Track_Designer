/** Menus: under the menu bar, at the pointer, and behind a button. */
import { type KeyboardEvent, type MouseEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '@/ui/Icon';
import { type CommandId, commandOf, isEnabled, labelOf, runCommand } from '../commands/table';
import { showKeys } from '../commands/keys';
import { useStudio } from '../state/store';

/** Something only this menu can do, because it is about one thing in particular. */
export interface MenuAction {
  readonly label: string;
  readonly icon?: IconName;
  readonly off?: boolean;
  readonly run: () => void;
}

/** A command, an action, a line between groups, or a small heading. */
export type MenuEntry = CommandId | MenuAction | '-' | { readonly heading: string };

/** Moves the focus with the arrow keys, as menus of the operating system do. */
export function moveFocus(event: KeyboardEvent<HTMLElement>): void {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)')];
  if (items.length === 0) return;
  event.preventDefault();
  const at = items.indexOf(document.activeElement as HTMLElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
  items[next].focus();
}

/** Told after every choice: whether it was made with the keyboard, and has not moved the focus somewhere else. */
type Done = (byKey: boolean) => void;
const byKey = (event: MouseEvent<HTMLElement>): boolean => event.detail === 0 && event.currentTarget === document.activeElement;

function Entry({ id, onDone }: { id: CommandId; onDone: Done }) {
  const state = useStudio();
  const command = commandOf(id);
  const checked = command.checked?.(state);
  return (
    <button
      type="button" className="menu-item" role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={checked} disabled={!isEnabled(id, state)}
      onClick={(e) => { runCommand(id); onDone(byKey(e)); }} onPointerEnter={(e) => e.currentTarget.focus({ preventScroll: true })}
    >
      <span className="menu-mark">{checked ? <Icon name="check" size={14} /> : command.icon ? <Icon name={command.icon} size={16} /> : null}</span>
      <span className="menu-label">{labelOf(id, state)}</span>
      {command.keys && <kbd>{showKeys(command.keys[0])}</kbd>}
    </button>
  );
}

function Action({ action, onDone }: { action: MenuAction; onDone: Done }) {
  return (
    <button type="button" className="menu-item" role="menuitem" disabled={action.off} onClick={(e) => { onDone(byKey(e)); action.run(); }} onPointerEnter={(e) => e.currentTarget.focus({ preventScroll: true })}>
      <span className="menu-mark">{action.icon && <Icon name={action.icon} size={16} />}</span>
      <span className="menu-label">{action.label}</span>
    </button>
  );
}

export function MenuList({ entries, onDone, label, focusFirst }: { entries: readonly MenuEntry[]; onDone: Done; label: string; focusFirst?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusFirst) ref.current?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus();
  }, [focusFirst]);
  return (
    <div ref={ref} className="menu" role="menu" aria-label={label} onKeyDown={moveFocus}>
      {entries.map((entry, i) =>
        entry === '-' ? <hr key={i} />
          : typeof entry === 'string' ? <Entry key={entry} id={entry} onDone={onDone} />
            : 'heading' in entry ? <p key={i} className="menu-heading">{entry.heading}</p> : <Action key={i} action={entry} onDone={onDone} />)}
    </div>
  );
}

/**
 * A menu at a place in the window, kept inside it. Closes on Escape, on a click elsewhere and on scrolling.
 * `button` is what opened it: that one closes it by itself.
 */
export function FloatingMenu({ x, y, entries, label, onClose, button }: {
  x: number; y: number; entries: readonly MenuEntry[]; label: string; onClose: () => void; button?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Looked up at once, because the first entry is about to take the focus.
  const [before] = useState(() => document.activeElement as HTMLElement | null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const { width, height } = box.getBoundingClientRect();
    box.style.left = `${Math.max(4, Math.min(x, innerWidth - width - 4))}px`;
    box.style.top = `${Math.max(4, y + height > innerHeight - 4 ? Math.max(4, y - height) : y)}px`;
  }, [x, y]);
  useEffect(() => {
    const outside = (e: Event) => { if (!ref.current?.contains(e.target as Node) && !button?.current?.contains(e.target as Node)) onClose(); };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Tab') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
      before?.focus();
    };
    addEventListener('pointerdown', outside, true);
    addEventListener('wheel', outside, true);
    addEventListener('keydown', key, true);
    addEventListener('blur', onClose);
    return () => {
      removeEventListener('pointerdown', outside, true);
      removeEventListener('wheel', outside, true);
      removeEventListener('keydown', key, true);
      removeEventListener('blur', onClose);
    };
  }, [onClose, button, before]);
  return <div ref={ref} className="floating-menu"><MenuList entries={entries} onDone={(keyboard) => { if (keyboard) before?.focus(); onClose(); }} label={label} focusFirst /></div>;
}
