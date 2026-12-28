/** The list of saved tracks and everything the page can do with it. */
import { create } from 'zustand';
import { writeDocument } from '@/core/document/parse';
import { newId } from '@/core/document/ids';
import { thumbnail } from '@/core/export/thumbnail';
import { MOST_BYTES, openText } from '@/core/import';
import { countOf } from '@/core/units';
import { download, fileName } from '@/platform/files';
import { isBackup, makeBackup, restoreBackup } from '@/storage/backup';
import { onOtherTabs } from '@/storage/channel';
import { cleanUpFirstVersion } from '@/storage/first-version';
import { bringLastChanges } from '@/storage/last-change';
import { countParts } from '@/storage/parts';
import { type TrackInfo, deleteEverything, deleteForGood, duplicateTrack, emptyOldBin, listTracks, loadTrack, moveToBin, renameTrack, saveTrack, takeFromBin } from '@/storage/tracks';
import { ask } from '@/ui/Confirm';
import { say } from '@/ui/messages';
import { amount } from './words';

/** A backup holds many tracks with their pictures, but a file beyond this would only stop the browser. */
const MOST_BACKUP_BYTES = 400_000_000;

interface List {
  /** Null until the first look into the storage. */
  readonly all: readonly TrackInfo[] | null;
  /** How many parts of their own the person has kept in the studio. */
  readonly parts: number;
  /** Why the storage cannot be used. */
  readonly error: string | null;
}

export const useList = create<List>(() => ({ all: null, parts: 0, error: null }));

const textOf = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong.');

export async function refresh(): Promise<void> {
  try {
    const [all, parts] = await Promise.all([listTracks(), countParts()]);
    useList.setState({ all, parts, error: null });
  } catch (error) {
    useList.setState({ all: [], parts: 0, error: textOf(error) });
  }
}

/** Does something with the storage, shows what went wrong, and brings the list up to date. */
async function change(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (error) {
    say(textOf(error), 'bad');
  }
  await refresh();
}

/** Tidies up, shows the list, and then follows what other tabs do. Returns a function that stops it. */
export function startList(): () => void {
  void change(async () => {
    for (const note of await bringLastChanges(thumbnail)) say(note);
    const recovered = await cleanUpFirstVersion(thumbnail);
    if (recovered) say(`A draft from the earlier version of this site was kept as “${recovered}”.`, 'good');
    await emptyOldBin();
  });
  return onOtherTabs(() => void refresh());
}

export const rename = (track: TrackInfo, title: string): Promise<void> => change(async () => {
  if (!(await renameTrack(track.id, title))) say('This track was changed in another tab at the same moment. Please try again.', 'bad');
});

export const copy = (track: TrackInfo): Promise<void> => change(async () => {
  await duplicateTrack(track.id);
  say(`“${track.title}” copied.`, 'good');
});

export const downloadOne = (track: TrackInfo): Promise<void> => change(async () => {
  const stored = await loadTrack(track.id);
  if (stored) download(writeDocument(stored.doc), fileName(stored.doc.title, 'trackforge'), 'application/json');
});

export const putBack = (track: TrackInfo): Promise<void> => change(() => takeFromBin(track.id));

export const bin = (track: TrackInfo): Promise<void> => change(async () => {
  await moveToBin(track.id);
  say(`“${track.title}” is in the bin.`, 'plain', { label: 'Put back', run: () => void putBack(track) });
});

export async function destroy(tracks: readonly TrackInfo[]): Promise<void> {
  const one = tracks.length === 1;
  const sure = await ask({
    title: one ? `Delete “${tracks[0].title}” for good?` : `Delete ${countOf(tracks.length, 'track')} for good?`,
    text: `${one ? 'The track and its versions are' : 'These tracks and their versions are'} removed from this browser. This cannot be undone.`, yes: 'Delete for good', danger: true,
  });
  if (sure) await change(() => deleteForGood(tracks.map((t) => t.id)));
}

export const backUp = (): Promise<void> => change(async () => {
  const { text, holds } = await makeBackup();
  // Swedish dates look like 2026-12-28, so the files stay in order.
  const day = new Date().toLocaleDateString('sv');
  download(text, fileName(`TrackForge backup ${day}`, 'json'), 'application/json');
  say(`Backup with ${amount(holds)} downloaded.`, 'good');
});

/** Adds track files and backups. Drawings need a size, and only the studio can ask for it. */
export const addFiles = (files: readonly File[]): Promise<void> => change(async () => {
  const added = { tracks: 0, parts: 0 };
  const problems: string[] = [];
  for (const file of files) {
    const text = file.size > MOST_BACKUP_BYTES ? '' : await file.text();
    const backup = readBackup(text);
    if (backup) {
      const { added: more, same, unreadable } = await restoreBackup(backup, thumbnail);
      added.tracks += more.tracks;
      added.parts += more.parts;
      const here = same.tracks + same.parts;
      if (here > 0) problems.push(`${amount(same)} of “${file.name}” ${here === 1 ? 'was' : 'were'} here already.`);
      if (unreadable > 0) problems.push(`${countOf(unreadable, 'thing')} in “${file.name}” could not be read.`);
      if (more.tracks + more.parts + here + unreadable === 0) problems.push(`There is nothing in “${file.name}”.`);
      continue;
    }
    const opened = file.size > MOST_BYTES ? { kind: 'error' as const, message: 'This file is too large to be a track.' } : openText(text, file.name);
    if (opened.kind === 'track') {
      await saveTrack({ ...opened.doc, id: newId('t') }, null, thumbnail(opened.doc));
      added.tracks++;
    } else {
      problems.push(opened.kind === 'error' ? `“${file.name}”: ${opened.message}` : `“${file.name}” is a drawing. Open it in the studio, which asks for its size.`);
    }
  }
  const done = added.tracks + added.parts > 0 ? `${amount(added)} added.` : '';
  if (done || problems.length > 0) say([done, ...problems.slice(0, 3)].filter(Boolean).join(' '), problems.length > 0 ? 'bad' : 'good');
});

function readBackup(text: string) {
  try {
    const input: unknown = JSON.parse(text);
    return isBackup(input) ? input : null;
  } catch {
    return null;
  }
}

export async function removeEverything(): Promise<void> {
  const { all, parts } = useList.getState();
  const sure = await ask({
    title: 'Delete everything?',
    text: `${amount({ tracks: all?.length ?? 0, parts })}, all versions and your settings are removed from this browser. This cannot be undone. Files you have downloaded are not touched.`,
    yes: 'Delete everything', danger: true,
  });
  if (!sure) return;
  try {
    await deleteEverything();
    location.reload();
  } catch (error) {
    say(textOf(error), 'bad');
  }
}
