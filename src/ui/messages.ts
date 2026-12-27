/** Short messages that anything on the page can send. `Toasts.tsx` shows them. */
import { create } from 'zustand';

export interface Message {
  readonly id: number;
  readonly text: string;
  readonly tone: 'plain' | 'good' | 'bad';
  readonly action?: { readonly label: string; readonly run: () => void };
}

export const useMessages = create<{ readonly list: readonly Message[] }>(() => ({ list: [] }));

let last = 0;

/** Shows a message for a few seconds. One that is already there starts over, and never more than three are shown. */
export function say(text: string, tone: Message['tone'] = 'plain', action?: Message['action']): void {
  const id = ++last;
  useMessages.setState((s) => ({ list: [...s.list.filter((m) => m.text !== text).slice(-2), { id, text, tone, action }] }));
  setTimeout(() => dismiss(id), action || tone === 'bad' ? 9000 : 4500);
}

export const dismiss = (id: number): void => useMessages.setState((s) => ({ list: s.list.filter((m) => m.id !== id) }));
