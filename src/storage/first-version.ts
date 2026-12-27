/**
 * Cleans up after the first version of the site, which had accounts.
 *
 * It kept one unsaved draft and a login token in this browser. The draft becomes a normal track.
 * The token is useless now, and a leftover key to a closed door still should not lie around.
 */
import { openText, trackFromDrawing } from '@/core/import';
import type { TrackDocument } from '@/core/document/types';
import { saveTrack } from './tracks';

const DRAFT = 'trackforge-editor-draft';
const TOKEN = /^sb-.*-auth-token/;

/** Returns the title of the recovered track, or null when there was nothing to recover. */
export async function cleanUpFirstVersion(picture: (doc: TrackDocument) => string): Promise<string | null> {
  let title: string | null = null;
  try {
    const draft = localStorage.getItem(DRAFT);
    if (draft) {
      const opened = openText(draft, 'Recovered draft');
      if (opened.kind === 'drawing') {
        const { doc } = trackFromDrawing(opened.drawing, opened.name);
        await saveTrack(doc, null, picture(doc));
        title = doc.title;
      }
      localStorage.removeItem(DRAFT);
    }
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    for (const key of keys) if (key && TOKEN.test(key)) localStorage.removeItem(key);
  } catch {
    // Without storage there is nothing to clean up.
  }
  return title;
}
