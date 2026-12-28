/** Tells other tabs of this site what changed, so that two tabs do not overwrite each other. */
export type TabMessage =
  | { readonly type: 'saved'; readonly trackId: string; readonly revision: number }
  | { readonly type: 'removed'; readonly trackId: string }
  | { readonly type: 'parts' }
  | { readonly type: 'cleared' };

const NAME = 'trackforge';
let channel: BroadcastChannel | null = null;

function open(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  channel ??= new BroadcastChannel(NAME);
  return channel;
}

export function tellOtherTabs(message: TabMessage): void {
  open()?.postMessage(message);
}

/** Calls back for messages from other tabs, never for this tab's own. Returns a function that stops it. */
export function onOtherTabs(listener: (message: TabMessage) => void): () => void {
  const c = open();
  if (!c) return () => undefined;
  const handler = (e: MessageEvent) => listener(e.data as TabMessage);
  c.addEventListener('message', handler);
  return () => c.removeEventListener('message', handler);
}

export function closeChannel(): void {
  channel?.close();
  channel = null;
}
