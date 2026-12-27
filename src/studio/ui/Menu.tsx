/** Menus made of commands: under the menu bar, and at the pointer. */
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef } from 'react';
import { type CommandId, commandOf, isEnabled, labelOf, runCommand } from '../commands/table';
import { showKeys } from '../commands/keys';
import { useStudio } from '../state/store';
import { Icon } from './Icon';

/** A command, a line between groups, or a small heading. */
export type MenuEntry = CommandId | '-' | { readonly heading: string };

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

function Entry({ id, onDone }: { id: CommandId; onDone: () => void }) {
  const state = useStudio();
  const command = commandOf(id);
  const checked = command.checked?.(state);
  return (
    <button
      type="button" className="menu-item" role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={checked} disabled={!isEnabled(id, state)}
      onClick={() => { runCommand(id); onDone(); }} onPointerEnter={(e) => e.currentTarget.focus({ preventScroll: true })}
    >
      <span className="menu-mark">{checked ? <Icon name="check" size={14} /> : command.icon ? <Icon name={command.icon} size={16} /> : null}</span>
      <span className="menu-label">{labelOf(id, state)}</span>
      {command.keys && <kbd>{showKeys(command.keys[0])}</kbd>}
    </button>
  );
}

export function MenuList({ entries, onDone, label, focusFirst }: { entries: readonly MenuEntry[]; onDone: () => void; label: string; focusFirst?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusFirst) ref.current?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus();
  }, [focusFirst]);
  return (
    <div ref={ref} className="menu" role="menu" aria-label={label} onKeyDown={moveFocus}>
      {entries.map((entry, i) =>
        entry === '-' ? <hr key={i} /> : typeof entry === 'object' ? <p key={i} className="menu-heading">{entry.heading}</p> : <Entry key={entry} id={entry} onDone={onDone} />)}
    </div>
  );
}

/** A menu at a place in the window, kept inside it. Closes on Escape, on a click elsewhere and on scrolling. */
export function FloatingMenu({ x, y, entries, label, onClose }: { x: number; y: number; entries: readonly MenuEntry[]; label: string; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const { width, height } = box.getBoundingClientRect();
    box.style.left = `${Math.max(4, Math.min(x, innerWidth - width - 4))}px`;
    box.style.top = `${Math.max(4, y + height > innerHeight - 4 ? Math.max(4, y - height) : y)}px`;
  }, [x, y]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const outside = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Tab') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
      before?.focus?.();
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
  }, [onClose]);
  return <div ref={ref} className="floating-menu"><MenuList entries={entries} onDone={onClose} label={label} focusFirst /></div>;
}
