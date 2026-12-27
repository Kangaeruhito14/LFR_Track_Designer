/** One file with every track, for moving to another browser or computer. */
import { newId } from '@/core/document/ids';
import { parseDocument } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';
import { listTracks, loadTrack, saveTrack } from './tracks';

const FORMAT = 'trackforge/backup';

export async function makeBackup(now = new Date()): Promise<{ text: string; count: number }> {
  const docs: TrackDocument[] = [];
  for (const info of await listTracks()) {
    if (info.deletedAt) continue;
    const loaded = await loadTrack(info.id);
    if (loaded) docs.push(loaded.doc);
  }
  return { text: JSON.stringify({ format: FORMAT, version: 1, savedAt: now.toISOString(), tracks: docs }), count: docs.length };
}

export const isBackup = (input: unknown): input is { tracks: unknown[] } =>
  typeof input === 'object' && input !== null && 'format' in input && input.format === FORMAT && 'tracks' in input && Array.isArray(input.tracks);

/**
 * Adds the tracks of a backup to this browser. Tracks that are here already are never replaced:
 * when both differ, the one from the backup is added as a copy.
 */
export async function restoreBackup(
  input: { tracks: unknown[] }, picture: (doc: TrackDocument) => string,
): Promise<{ added: number; same: number; unreadable: number }> {
  const known = new Map((await listTracks()).map((t) => [t.id, t]));
  const result = { added: 0, same: 0, unreadable: 0 };
  for (const raw of input.tracks.slice(0, 5000)) {
    const parsed = parseDocument(raw);
    if (!parsed.ok) {
      result.unreadable++;
      continue;
    }
    const mine = known.get(parsed.doc.id);
    if (mine && !mine.deletedAt && mine.updatedAt === parsed.doc.updatedAt) {
      result.same++;
      continue;
    }
    const doc = mine ? { ...parsed.doc, id: newId('t'), title: `${parsed.doc.title} (from backup)`.slice(0, 120) } : parsed.doc;
    await saveTrack(doc, null, picture(doc));
    result.added++;
  }
  return result;
}
