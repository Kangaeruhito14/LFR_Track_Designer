/**
 * The last change before a page closes.
 *
 * The database needs a moment, and a page that closes may not get it: Firefox even stops the page while it
 * asks whether to leave. `localStorage` writes at once, so the change waits there for the next visit.
 */
import { newId } from '@/core/document/ids';
import { parseDocument } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';
import { saveTrack } from './tracks';

const PREFIX = 'trackforge-last-change-';
/** Every page has a place of its own, so that two tabs with the same track do not write over each other. */
const OWN = PREFIX + newId('p');

/** `revision` is the stored one that the change is based on. False when there is no room for the track. */
export function keepLastChange(doc: TrackDocument, revision: number | null): boolean {
  try {
    localStorage.setItem(OWN, JSON.stringify({ doc: { ...doc, updatedAt: new Date().toISOString() }, revision }));
    return true;
  } catch {
    return false;
  }
}

/** What this page kept is in the database now, or not wanted any more. */
export function dropLastChange(): void {
  try {
    localStorage.removeItem(OWN);
  } catch {
    // Where nothing can be stored, there is nothing to remove.
  }
}

function read(text: string | null): { doc: TrackDocument; revision: number | null } | null {
  try {
    const kept = JSON.parse(text ?? '') as { doc?: unknown; revision?: unknown };
    const parsed = parseDocument(kept.doc);
    return parsed.ok ? { doc: parsed.doc, revision: typeof kept.revision === 'number' ? kept.revision : null } : null;
  } catch {
    return null;
  }
}

/**
 * Puts what was kept into the tracks. Call it before any track is listed or opened. When a track has gone
 * on in the meantime, the change becomes a track of its own. The answer is what the person should know.
 */
export async function bringLastChanges(picture: (doc: TrackDocument) => string): Promise<string[]> {
  let keys: (string | null)[] = [];
  try {
    keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
  } catch {
    // Without storage nothing was kept.
  }
  const notes: string[] = [];
  for (const key of keys) {
    if (!key?.startsWith(PREFIX)) continue;
    const kept = read(localStorage.getItem(key));
    if (kept) {
      const { doc, revision } = kept;
      if (!(await saveTrack(doc, revision, picture(doc))).ok) {
        const title = `${doc.title} (copy)`.slice(0, 120);
        await saveTrack({ ...doc, id: newId('t'), title }, null, picture(doc));
        notes.push(`“${doc.title}” was changed in two places. The change that was made here before the page was closed is in “${title}”.`);
      }
    }
    // Only now: if the database cannot be used today, the change waits for another day.
    localStorage.removeItem(key);
  }
  return notes;
}
