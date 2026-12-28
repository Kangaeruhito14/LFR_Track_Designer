/** Pieces of track that the person keeps, to use them again. Each one is a small track, see core/document/part.ts. */
import { parseDocument } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';
import { tellOtherTabs } from './channel';
import { done, transaction } from './db';

/** Every part that can be read, the newest first. */
export async function listParts(): Promise<TrackDocument[]> {
  const all = await transaction(['parts'], 'readonly', (s) => done(s('parts').getAll() as IDBRequest<unknown[]>));
  // They may come from an older version of the site, so they pass the same gate as files.
  const read = all.map(parseDocument).flatMap((parsed) => (parsed.ok ? [parsed.doc] : []));
  return read.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const countParts = (): Promise<number> => transaction(['parts'], 'readonly', (s) => done(s('parts').count()));

/** Stores a new part, or an existing one with another name. */
export async function savePart(part: TrackDocument): Promise<void> {
  await transaction(['parts'], 'readwrite', (s) => done(s('parts').put(part)));
  tellOtherTabs({ type: 'parts' });
}

export async function deletePart(id: string): Promise<void> {
  await transaction(['parts'], 'readwrite', (s) => done(s('parts').delete(id)));
  tellOtherTabs({ type: 'parts' });
}
