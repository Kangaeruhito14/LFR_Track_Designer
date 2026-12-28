/** One file with every track and every part of one's own, for moving to another browser or computer. */
import { newId } from '@/core/document/ids';
import { parseDocument } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';
import { listParts, savePart } from './parts';
import { listTracks, loadTrack, saveTrack } from './tracks';

const FORMAT = 'trackforge/backup';

interface Backup {
  readonly tracks: readonly unknown[];
  /** Missing in backups from before there were any. */
  readonly parts?: unknown;
}

export interface Amount {
  readonly tracks: number;
  readonly parts: number;
}

export async function makeBackup(now = new Date()): Promise<{ text: string; holds: Amount }> {
  const docs: TrackDocument[] = [];
  for (const info of await listTracks()) {
    if (info.deletedAt) continue;
    const loaded = await loadTrack(info.id);
    if (loaded) docs.push(loaded.doc);
  }
  const parts = await listParts();
  return { text: JSON.stringify({ format: FORMAT, version: 1, savedAt: now.toISOString(), tracks: docs, parts }), holds: { tracks: docs.length, parts: parts.length } };
}

export const isBackup = (input: unknown): input is Backup =>
  typeof input === 'object' && input !== null && 'format' in input && input.format === FORMAT && 'tracks' in input && Array.isArray(input.tracks);

/** A backup never replaces what is here. When both differ, the one from the backup becomes a copy with this name. */
const asCopy = (doc: TrackDocument, id: string): TrackDocument => ({ ...doc, id, title: `${doc.title} (from backup)`.slice(0, 120) });

/** Adds what is in a backup to this browser. `same` was here already. */
export async function restoreBackup(
  input: Backup, picture: (doc: TrackDocument) => string,
): Promise<{ added: Amount; same: Amount; unreadable: number }> {
  const [added, same] = [{ tracks: 0, parts: 0 }, { tracks: 0, parts: 0 }];
  let unreadable = 0;
  const each = async (list: readonly unknown[], work: (doc: TrackDocument) => Promise<void>): Promise<void> => {
    for (const raw of list.slice(0, 5000)) {
      const parsed = parseDocument(raw);
      if (parsed.ok) await work(parsed.doc);
      else unreadable++;
    }
  };

  const tracks = new Map((await listTracks()).map((t) => [t.id, t]));
  await each(input.tracks, async (read) => {
    const mine = tracks.get(read.id);
    if (mine && !mine.deletedAt && mine.updatedAt === read.updatedAt) {
      same.tracks++;
      return;
    }
    const doc = mine ? asCopy(read, newId('t')) : read;
    await saveTrack(doc, null, picture(doc));
    added.tracks++;
  });

  const parts = new Map((await listParts()).map((p) => [p.id, p]));
  await each(Array.isArray(input.parts) ? input.parts : [], async (read) => {
    const mine = parts.get(read.id);
    if (mine?.updatedAt === read.updatedAt) {
      same.parts++;
      return;
    }
    await savePart(mine ? asCopy(read, newId('p')) : read);
    added.parts++;
  });
  return { added, same, unreadable };
}
