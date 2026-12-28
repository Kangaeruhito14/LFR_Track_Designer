/**
 * Saves the open track in this browser a moment after every change.
 *
 * Every save names the revision it is based on. When another tab has saved the same track in the
 * meantime, nothing is overwritten: the person decides which one to keep.
 */
import { thumbnail } from '@/core/export/thumbnail';
import { newId } from '@/core/document/ids';
import type { TrackDocument } from '@/core/document/types';
import { onOtherTabs } from '@/storage/channel';
import { StorageUnavailable } from '@/storage/db';
import { dropLastChange, keepLastChange } from '@/storage/last-change';
import { loadTrack, saveTrack } from '@/storage/tracks';
import { addVersion } from '@/storage/versions';
import { say } from '@/ui/messages';
import { currentDoc, get, openDoc, set, useStudio } from './store';

const WAIT = 700;
const VERSION_EVERY = 10 * 60_000;

let trackId = '';
/** Null until the track has been saved for the first time. */
let revision: number | null = null;
let savedDoc: TrackDocument | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;
let lastVersion = 0;

export const textOf = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong.');

/** Puts the track into the address, so that a reload opens it again. A track nobody has saved has none. */
const showAddress = (id: string | null): void => {
  const url = new URL(location.href);
  url.search = id === null ? '' : `?id=${encodeURIComponent(id)}`;
  url.hash = '';
  window.history.replaceState(null, '', url);
};

/**
 * Makes this the open track. `known` is its stored revision, or null when it is new. A new track is
 * stored with its first change, or at once with `keep`.
 */
export function beginTrack(doc: TrackDocument, known: number | null, keep = false): void {
  clearTimeout(timer);
  dropLastChange();
  trackId = doc.id;
  revision = known;
  savedDoc = keep ? null : doc;
  lastVersion = 0;
  set({ save: { state: keep ? 'waiting' : known === null ? 'new' : 'saved' } });
  openDoc(doc);
  showAddress(known === null ? null : doc.id);
  if (keep) void saveNow();
}

const isUnsaved = (): boolean => get().phase === 'ready' && currentDoc() !== savedDoc && currentDoc().id === trackId;
/** What went wrong stays on the screen until a save succeeds, or it would come and go with every change. */
const isTrouble = (): boolean => get().save.state === 'off' || get().save.state === 'failed';

async function save(): Promise<void> {
  const doc = currentDoc();
  if (doc === savedDoc || doc.id !== trackId || get().save.state === 'conflict') return;
  if (!isTrouble()) set({ save: { state: 'saving' } });
  const picture = thumbnail(doc);
  try {
    // The state before the first change of a session is kept, and then one every few minutes.
    if (savedDoc && revision !== null && Date.now() - lastVersion > VERSION_EVERY) {
      await addVersion(savedDoc, thumbnail(savedDoc));
      lastVersion = Date.now();
    }
    const result = await saveTrack({ ...doc, updatedAt: new Date().toISOString() }, revision, picture);
    if (doc.id !== trackId) return;
    if (!result.ok) {
      set({ save: { state: 'conflict' } });
      return;
    }
    if (revision === null) showAddress(doc.id);
    revision = result.revision;
    savedDoc = doc;
    if (!isUnsaved()) dropLastChange();
    set({ save: { state: isUnsaved() ? 'waiting' : 'saved' } });
  } catch (error) {
    set({ save: error instanceof StorageUnavailable ? { state: 'off', message: textOf(error) } : { state: 'failed', message: textOf(error) } });
  }
}

/** Saves without waiting. Saves never overlap. */
export async function saveNow(): Promise<void> {
  clearTimeout(timer);
  while (running) await running;
  running = save().finally(() => { running = null; });
  await running;
  if (isUnsaved() && get().save.state === 'waiting') schedule();
}

function schedule(): void {
  clearTimeout(timer);
  timer = setTimeout(() => void saveNow(), WAIT);
}

export function startAutosave(): () => void {
  const stopStore = useStudio.subscribe((s, before) => {
    if (s.history.present === before.history.present || s.phase !== 'ready') return;
    if (s.save.state === 'conflict' || s.history.present === savedDoc) return;
    if (s.save.state !== 'saving' && !isTrouble()) set({ save: { state: 'waiting' } });
    schedule();
  });
  const onAway = () => {
    if (!isUnsaved() || get().save.state === 'conflict') return;
    keepLastChange(currentDoc(), revision);
    void saveNow();
  };
  // On a phone this is the last thing a page hears before it is closed.
  const onHide = () => {
    if (document.visibilityState === 'hidden') onAway();
  };
  const onLeave = (event: BeforeUnloadEvent) => {
    if (!isUnsaved()) return;
    const sure = !isTrouble() && get().save.state !== 'conflict';
    const kept = keepLastChange(currentDoc(), revision);
    void saveNow();
    if (!kept || !sure) event.preventDefault();
  };
  // The page comes back as it was left, but its track may have gone on elsewhere.
  const onReturn = (event: PageTransitionEvent) => {
    if (event.persisted) void (isUnsaved() ? saveNow() : reload());
  };
  document.addEventListener('visibilitychange', onHide);
  addEventListener('beforeunload', onLeave);
  addEventListener('pagehide', onAway);
  addEventListener('pageshow', onReturn);
  const stopTabs = onOtherTabs((m) => {
    if (m.type === 'cleared') {
      // The stored copy is gone. What is on this screen is only stored again if the person goes on with it.
      revision = null;
      savedDoc = currentDoc();
      set({ save: { state: 'new' } });
      return;
    }
    if (m.type === 'parts' || m.trackId !== trackId) return;
    if (m.type === 'removed') {
      say('This track was deleted in another tab. It is stored again as soon as you change something.', 'bad');
      return;
    }
    if (m.revision === revision) return;
    // Nothing of our own to lose: simply show what the other tab saved.
    if (isUnsaved()) set({ save: { state: 'conflict' } });
    else void reload();
  });
  return () => {
    stopStore();
    stopTabs();
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onHide);
    removeEventListener('beforeunload', onLeave);
    removeEventListener('pagehide', onAway);
    removeEventListener('pageshow', onReturn);
  };
}

/** Shows the stored version, dropping what is only on this screen. Does nothing when it is the one shown. */
export async function reload(): Promise<void> {
  const stored = await loadTrack(trackId).catch(() => null);
  if (!stored && get().save.state === 'conflict') {
    // The other one was deleted in the meantime, so there is nothing left to choose.
    revision = null;
    set({ save: { state: 'waiting' } });
    await saveNow();
  }
  if (!stored || stored.revision === revision) return;
  const { view } = get();
  beginTrack(stored.doc, stored.revision);
  set({ view });
}

/** After a conflict: keeps what is on this screen as a track of its own. */
export function keepAsCopy(): void {
  const doc = currentDoc();
  const { view } = get();
  beginTrack({ ...doc, id: newId('t'), title: `${doc.title} (copy)` }, null, true);
  set({ view });
  say('Kept as a separate track.', 'good');
}
