/** Connects the keyboard to the board. */
import { get, set } from '../state/store';
import { TOOLS } from '../tools';
import { setCursor } from '../tools/select';
import { nudge } from './arrange';
import { isTyping, keyOf } from './keys';
import { type CommandId, COMMANDS, commandOf, isEnabled, runCommand } from './table';

/** While the space bar is down, dragging moves the view with any tool. */
export const held = { space: false };

const byKey = new Map<string, CommandId>();
for (const id of Object.keys(COMMANDS) as CommandId[]) for (const key of commandOf(id).keys ?? []) byKey.set(key, id);

/** The browser handles these itself and tells us through its clipboard events. */
const CLIPBOARD: ReadonlySet<string> = new Set(['mod+c', 'mod+x', 'mod+v']);
/** These work even while something is being typed. */
const ALWAYS: ReadonlySet<string> = new Set(['mod+k', 'mod+s', 'mod+p', 'mod+e', 'mod+o']);

const ARROWS: Readonly<Record<string, readonly [number, number]>> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };

/** What has a use of its own for a key: Enter and Space press buttons, the arrow keys move inside menus and tabs. */
const PRESSED = 'button, a, summary, input, [role="menu"]';
const MOVED_IN = 'input, [role="menu"], [role="menubar"], [role="tablist"]';

/** Set by the canvas while something is being dragged. Escape calls it. */
export const dragging: { cancel: (() => void) | null } = { cancel: null };

function onKeyDown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing || get().phase !== 'ready' || document.querySelector('dialog[open]')) return;
  const key = keyOf(event);
  if (isTyping(event.target) && !ALWAYS.has(key)) return;
  const bare = key.replace('shift+', '');
  const onControl = event.target instanceof HTMLElement && event.target.closest(bare in ARROWS ? MOVED_IN : PRESSED) !== null;

  if (key === 'escape' && dragging.cancel) {
    dragging.cancel();
    event.preventDefault();
    return;
  }
  if (dragging.cancel) return;
  if (event.code === 'Space' && !onControl) {
    held.space = true;
    setCursor('grab');
    event.preventDefault();
    return;
  }
  if (!event.ctrlKey && !event.metaKey && !onControl && TOOLS[get().tool].tool.key?.(event)) {
    event.preventDefault();
    return;
  }
  if (bare in ARROWS && !onControl) {
    const [x, y] = ARROWS[bare];
    const by = event.shiftKey ? Math.max(get().settings.gridMm, 1) : 1;
    // With nothing to move, the keys scroll the panel.
    if (nudge(x * by, y * by)) event.preventDefault();
    return;
  }
  if (key === 'enter' && !onControl && get().tool === 'select' && get().selection.size === 1) {
    const [id] = get().selection;
    const e = get().history.present.elements.find((x) => x.id === id);
    if (e?.type === 'path' || e?.type === 'zone') set({ tool: 'points' });
    return;
  }
  if (CLIPBOARD.has(key)) return;
  const id = byKey.get(key);
  if (!id) return;
  event.preventDefault();
  if (event.repeat && !/^(undo|redo|zoom)/.test(id)) return;
  if (isEnabled(id)) runCommand(id);
}

function onKeyUp(event: KeyboardEvent): void {
  if (event.code !== 'Space' || !held.space) return;
  held.space = false;
  setCursor(TOOLS[get().tool].tool.cursor);
}
const release = (): void => { held.space = false; };

export function startShortcuts(): () => void {
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', release);
  return () => {
    removeEventListener('keydown', onKeyDown);
    removeEventListener('keyup', onKeyUp);
    removeEventListener('blur', release);
  };
}
