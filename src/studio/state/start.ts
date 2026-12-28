/** Decides which track to show when the studio opens. */
import { thumbnail } from '@/core/export/thumbnail';
import { StorageUnavailable } from '@/storage/db';
import { cleanUpFirstVersion } from '@/storage/first-version';
import { bringLastChanges } from '@/storage/last-change';
import { loadSettings } from '@/storage/settings';
import { hasSharedTrack, readSharedTrack } from '@/storage/share';
import { emptyOldBin, loadTrack } from '@/storage/tracks';
import { findTemplate } from '@/templates';
import { createDocument } from '@/core/document/create';
import type { TrackDocument } from '@/core/document/types';
import { newTrackFor } from '@/core/rules/new-track';
import { PROFILES } from '@/core/rules/profiles';
import { newId } from '@/core/document/ids';
import { say } from '@/ui/messages';
import { beginTrack, textOf } from './autosave';
import { openDialog, set } from './store';

/** Keeps the address, so that a reload opens the same link or template again. */
function beginFromAddress(doc: TrackDocument): void {
  const { href } = location;
  beginTrack({ ...doc, id: newId('t') }, null);
  history.replaceState(null, '', href);
}

async function open(): Promise<void> {
  const query = new URLSearchParams(location.search);
  if (hasSharedTrack(location.hash)) {
    const shared = await readSharedTrack(location.hash);
    if (shared.ok) {
      beginFromAddress(shared.doc);
      say(`“${shared.doc.title}” opened from a link. Your changes make a copy on this device.`);
      return;
    }
    say(shared.error, 'bad');
  }
  const id = query.get('id');
  if (id) {
    try {
      const stored = await loadTrack(id);
      if (stored) {
        beginTrack(stored.doc, stored.revision);
        if (stored.warnings.length > 0) say(`Some parts of this track could not be read. ${stored.warnings.join(' ')}`, 'bad');
        return;
      }
      say('This track is not on this device. Tracks stay in the browser where they were made.', 'bad');
    } catch (error) {
      say(textOf(error), 'bad');
    }
  }
  const template = query.get('template');
  if (template) {
    const found = findTemplate(template);
    if (found) {
      beginFromAddress(found.build());
      return;
    }
  }
  const rulebook = PROFILES.find((p) => p.id === query.get('rules'));
  if (rulebook) {
    beginFromAddress(newTrackFor(rulebook));
    return;
  }
  beginTrack(createDocument(), null);
  openDialog('new');
}

export async function start(): Promise<void> {
  set({ settings: loadSettings() });
  // Where the database cannot be used, opening the track says so.
  const notes = await bringLastChanges(thumbnail).catch(() => []);
  await open();
  for (const note of notes) say(note);
  try {
    const recovered = await cleanUpFirstVersion(thumbnail);
    if (recovered) say(`A draft from the earlier version of this site was kept as “${recovered}”.`, 'good');
    await emptyOldBin();
  } catch (error) {
    if (error instanceof StorageUnavailable) set({ save: { state: 'off', message: textOf(error) } });
  }
}
