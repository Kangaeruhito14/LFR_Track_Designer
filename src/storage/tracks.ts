/** The tracks saved in this browser. */
import { newId } from '@/core/document/ids';
import { parseDocument } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';
import { closeChannel, tellOtherTabs } from './channel';
import { deleteDatabase, done, transaction } from './db';

/** What the list of tracks shows. */
export interface TrackInfo {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Goes up by one with every save. */
  readonly revision: number;
  readonly widthMm: number;
  readonly heightMm: number;
  /** A small SVG picture, or empty. */
  readonly picture: string;
  /** Set while the track is in the bin. */
  readonly deletedAt?: string;
}

interface StoredDocument {
  readonly id: string;
  readonly doc: unknown;
}

/** Tracks stay in the bin this long. */
export const BIN_DAYS = 30;

/** The content of a track as text, whatever order its fields are in and whenever it was saved. */
const contentOf = (doc: unknown): string => JSON.stringify({ ...(doc as TrackDocument), updatedAt: '' }, (_, value: unknown) =>
  (typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value));

export type SaveResult =
  | { readonly ok: true; readonly revision: number }
  /** Another tab saved this track in the meantime. Nothing was written. */
  | { readonly ok: false; readonly revision: number };

/** Every track, newest first, including those in the bin. */
export async function listTracks(): Promise<TrackInfo[]> {
  const all = await transaction(['tracks'], 'readonly', (s) => done(s('tracks').getAll() as IDBRequest<TrackInfo[]>));
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function loadTrack(id: string): Promise<{ doc: TrackDocument; revision: number; warnings: readonly string[] } | null> {
  const [info, stored] = await transaction(['tracks', 'documents'], 'readonly', async (s) => [
    await done(s('tracks').get(id) as IDBRequest<TrackInfo | undefined>),
    await done(s('documents').get(id) as IDBRequest<StoredDocument | undefined>),
  ] as const);
  if (!info || !stored) return null;
  // Stored tracks may come from an older version of the site, so they pass the same gate as files.
  const parsed = parseDocument(stored.doc);
  if (!parsed.ok) throw new Error(parsed.error);
  return { doc: parsed.doc, revision: info.revision, warnings: parsed.warnings };
}

/**
 * Saves a track. `revision` is the one it was loaded with, or null for a new track. When the stored
 * track is newer than that, nothing is written and the answer says so, unless both are the same.
 */
export async function saveTrack(doc: TrackDocument, revision: number | null, picture: string): Promise<SaveResult> {
  const result = await transaction(['tracks', 'documents'], 'readwrite', async (s): Promise<SaveResult> => {
    const known = await done(s('tracks').get(doc.id) as IDBRequest<TrackInfo | undefined>);
    if (known && known.revision !== revision) {
      const stored = await done(s('documents').get(doc.id) as IDBRequest<StoredDocument | undefined>);
      return { ok: contentOf(stored?.doc) === contentOf(doc), revision: known.revision };
    }
    const next = (known?.revision ?? 0) + 1;
    const info: TrackInfo = {
      id: doc.id, title: doc.title, createdAt: doc.createdAt, updatedAt: doc.updatedAt, revision: next,
      widthMm: doc.board.widthMm, heightMm: doc.board.heightMm, picture,
    };
    await done(s('tracks').put(info));
    await done(s('documents').put({ id: doc.id, doc } satisfies StoredDocument));
    return { ok: true, revision: next };
  });
  if (result.ok) tellOtherTabs({ type: 'saved', trackId: doc.id, revision: result.revision });
  return result;
}

/** A copy with ids of its own. Returns the copy's id. */
export async function duplicateTrack(id: string): Promise<string | null> {
  const loaded = await loadTrack(id);
  if (!loaded) return null;
  const now = new Date().toISOString();
  const doc: TrackDocument = { ...loaded.doc, id: newId('t'), title: `${loaded.doc.title} (copy)`.slice(0, 120), createdAt: now, updatedAt: now };
  const info = (await listTracks()).find((t) => t.id === id);
  await saveTrack(doc, null, info?.picture ?? '');
  return doc.id;
}

/** Gives a stored track another name. Returns false when it is gone, or was changed in another tab at the same moment. */
export async function renameTrack(id: string, title: string): Promise<boolean> {
  const loaded = await loadTrack(id);
  if (!loaded) return false;
  const picture = (await listTracks()).find((t) => t.id === id)?.picture ?? '';
  return (await saveTrack({ ...loaded.doc, title, updatedAt: new Date().toISOString() }, loaded.revision, picture)).ok;
}

async function setDeleted(id: string, deletedAt: string | undefined): Promise<void> {
  await transaction(['tracks'], 'readwrite', async (s) => {
    const info = await done(s('tracks').get(id) as IDBRequest<TrackInfo | undefined>);
    if (!info) return;
    const { deletedAt: _, ...rest } = info;
    await done(s('tracks').put(deletedAt ? { ...rest, deletedAt } : rest));
  });
}

export async function moveToBin(id: string): Promise<void> {
  await setDeleted(id, new Date().toISOString());
  tellOtherTabs({ type: 'removed', trackId: id });
}

export const takeFromBin = (id: string): Promise<void> => setDeleted(id, undefined);

/** Deletes tracks and their versions for good. */
export async function deleteForGood(ids: readonly string[]): Promise<void> {
  await transaction(['tracks', 'documents', 'versions'], 'readwrite', async (s) => {
    for (const id of ids) {
      await done(s('tracks').delete(id));
      await done(s('documents').delete(id));
      const versions = await done(s('versions').index('trackId').getAllKeys(id));
      for (const key of versions) await done(s('versions').delete(key));
    }
  });
  for (const trackId of ids) tellOtherTabs({ type: 'removed', trackId });
}

/** Deletes what has been in the bin for too long. */
export async function emptyOldBin(now = new Date()): Promise<void> {
  const limit = new Date(now.getTime() - BIN_DAYS * 86_400_000).toISOString();
  const old = (await listTracks()).filter((t) => t.deletedAt && t.deletedAt < limit).map((t) => t.id);
  if (old.length > 0) await deleteForGood(old);
}

/** Removes everything this site has ever stored in this browser. Reload the page afterwards. */
export async function deleteEverything(): Promise<void> {
  tellOtherTabs({ type: 'cleared' });
  closeChannel();
  await deleteDatabase();
  for (const store of [localStorage, sessionStorage]) {
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i));
    for (const key of keys) if (key?.startsWith('trackforge')) store.removeItem(key);
  }
  // The copy of the site for use without a connection. The next visit makes a new one.
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
  if (typeof caches !== 'undefined') for (const name of await caches.keys()) await caches.delete(name);
}
