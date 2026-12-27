/** Earlier states of a track, so that a mistake found tomorrow can still be undone. */
import { newId } from '@/core/document/ids';
import { parseDocument } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';
import { done, transaction } from './db';

export interface Version {
  readonly id: string;
  readonly trackId: string;
  readonly savedAt: string;
  /** Given by the person. Versions without a name are made automatically and are cleared out in time. */
  readonly name?: string;
  readonly picture: string;
}

type StoredVersion = Version & { readonly doc: unknown };

/** Automatic versions kept for each track. Named ones are always kept. */
export const AUTOMATIC_VERSIONS = 20;

const ofTrack = (store: IDBObjectStore, trackId: string): Promise<StoredVersion[]> =>
  done(store.index('trackId').getAll(trackId) as IDBRequest<StoredVersion[]>);

/** Newest first. */
export async function listVersions(trackId: string): Promise<Version[]> {
  const all = await transaction(['versions'], 'readonly', (s) => ofTrack(s('versions'), trackId));
  return all.sort((a, b) => b.savedAt.localeCompare(a.savedAt)).map(({ doc: _, ...version }) => version);
}

/** Keeps the current state. Without a name it is skipped when nothing changed since the last one. */
export async function addVersion(doc: TrackDocument, picture: string, name?: string, now = new Date()): Promise<void> {
  await transaction(['versions'], 'readwrite', async (s) => {
    const store = s('versions');
    const known = (await ofTrack(store, doc.id)).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    if (!name && known[0] && (known[0].doc as TrackDocument).updatedAt === doc.updatedAt) return;
    const version: StoredVersion = {
      id: newId('v'), trackId: doc.id, savedAt: now.toISOString(), picture, doc, ...(name ? { name: name.slice(0, 80) } : {}),
    };
    await done(store.put(version));
    const automatic = [version, ...known].filter((v) => !v.name);
    for (const old of automatic.slice(AUTOMATIC_VERSIONS)) await done(store.delete(old.id));
  });
}

export async function loadVersion(id: string): Promise<TrackDocument | null> {
  const stored = await transaction(['versions'], 'readonly', (s) => done(s('versions').get(id) as IDBRequest<StoredVersion | undefined>));
  if (!stored) return null;
  const parsed = parseDocument(stored.doc);
  return parsed.ok ? parsed.doc : null;
}

export async function deleteVersion(id: string): Promise<void> {
  await transaction(['versions'], 'readwrite', (s) => done(s('versions').delete(id)));
}
