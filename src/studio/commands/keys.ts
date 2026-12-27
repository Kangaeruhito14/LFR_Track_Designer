/** Reads and shows key combinations such as `mod+shift+z`. `mod` is Ctrl, or Cmd on a Mac. */

export const isMac = (): boolean => /mac|iphone|ipad/i.test(navigator.platform);

/** Names the keys of an event the way the command table does. */
export function keyOf(event: KeyboardEvent): string {
  const mod = isMac() ? event.metaKey : event.ctrlKey;
  // With Shift the browser reports the character. Digits are matched by their place on the keyboard.
  const digit = /^Digit(\d)$/.exec(event.code);
  const key = digit && event.shiftKey ? digit[1] : event.key.length === 1 ? event.key.toLowerCase() : event.key.toLowerCase();
  // Characters that need Shift already contain it.
  const shift = event.shiftKey && (key.length > 1 || /[a-z0-9]/.test(key));
  return `${mod ? 'mod+' : ''}${event.altKey ? 'alt+' : ''}${shift ? 'shift+' : ''}${key === ' ' ? 'space' : key}`;
}

const NAMES: Readonly<Record<string, string>> = {
  delete: 'Del', backspace: 'Backspace', escape: 'Esc', enter: 'Enter', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→', tab: 'Tab', space: 'Space',
};

export function showKeys(keys: string): string {
  const mac = isMac();
  const parts = keys.split(/\+(?=.)/).map((part) => {
    if (part === 'mod') return mac ? '⌘' : 'Ctrl';
    if (part === 'shift') return mac ? '⇧' : 'Shift';
    if (part === 'alt') return mac ? '⌥' : 'Alt';
    return NAMES[part] ?? part.toUpperCase();
  });
  return parts.join(mac ? '' : '+');
}

/** Keys typed into a field belong to the field. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'range', 'color'].includes(target.type);
}
