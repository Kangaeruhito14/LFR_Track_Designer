import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { board, component, line, withElements } from '../../tests/support/build';
import type { TrackDocument } from '@/core/document/types';
import { isBackup, makeBackup, restoreBackup } from './backup';
import { closeDatabase, deleteDatabase, transaction, done } from './db';
import { bringLastChanges, dropLastChange, keepLastChange } from './last-change';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from './settings';
import { hasSharedTrack, readSharedTrack, shareLink } from './share';
import { deleteEverything, deleteForGood, duplicateTrack, emptyOldBin, listTracks, loadTrack, moveToBin, saveTrack, takeFromBin } from './tracks';
import { AUTOMATIC_VERSIONS, addVersion, deleteVersion, listVersions, loadVersion } from './versions';

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; },
  };
};
vi.stubGlobal('localStorage', memory());
vi.stubGlobal('sessionStorage', memory());

const track = (title: string, extra: Partial<TrackDocument> = {}): TrackDocument =>
  ({ ...withElements(board(), line('a', [[100, 200], [1100, 200]]), component('c', 'eight', 1000, 900)), title, ...extra });

beforeEach(async () => {
  await deleteDatabase();
  localStorage.clear();
});

describe('saving tracks', () => {
  it('gives back exactly what was saved', async () => {
    const doc = track('One');
    expect(await saveTrack(doc, null, '<svg/>')).toEqual({ ok: true, revision: 1 });
    await closeDatabase();
    expect(await loadTrack(doc.id)).toEqual({ doc, revision: 1, warnings: [] });
    expect((await listTracks())[0]).toMatchObject({ title: 'One', widthMm: 3000, picture: '<svg/>' });
    expect(await loadTrack('nope')).toBeNull();
  });

  it('never writes over a newer version from another tab', async () => {
    const doc = track('One');
    await saveTrack(doc, null, '');
    expect(await saveTrack({ ...doc, title: 'Tab A' }, 1, '')).toEqual({ ok: true, revision: 2 });
    expect(await saveTrack({ ...doc, title: 'Tab B' }, 1, '')).toEqual({ ok: false, revision: 2 });
    expect((await loadTrack(doc.id))!.doc.title).toBe('Tab A');
  });

  it('is no conflict when both tabs have the same', async () => {
    const doc = track('One');
    await saveTrack(doc, null, '');
    await saveTrack({ ...doc, title: 'Same' }, 1, '');
    const { title: _, ...rest } = doc;
    expect(await saveTrack({ title: 'Same', ...rest, updatedAt: '2030-01-01T00:00:00.000Z' }, 1, '')).toEqual({ ok: true, revision: 2 });
  });

  it('stores all of a change or none of it', async () => {
    const doc = track('One');
    await expect(transaction(['tracks', 'documents'], 'readwrite', async (s) => {
      await done(s('tracks').put({ id: doc.id, title: 'half', updatedAt: '' }));
      throw new Error('stop');
    })).rejects.toThrow('stop');
    expect(await listTracks()).toEqual([]);
  });

  it('checks what it reads, in case it was written by something else', async () => {
    const doc = track('One');
    await saveTrack(doc, null, '');
    await transaction(['documents'], 'readwrite', (s) => done(s('documents').put({ id: doc.id, doc: { ...doc, evil: 1, elements: [...doc.elements, { type: 'x' }] } })));
    const loaded = (await loadTrack(doc.id))!;
    expect(loaded.doc).toEqual(doc);
    expect(loaded.warnings).toHaveLength(1);
  });
});

describe('the last change before a page closes', () => {
  const picture = () => '<svg/>';

  /** As if the page had been closed, and another one had been opened. */
  const nextPage = (name: string) => {
    const [own] = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter((k) => !k.startsWith('trackforge-last-change-old'));
    localStorage.setItem(`trackforge-last-change-old-${name}`, localStorage.getItem(own)!);
    localStorage.removeItem(own);
  };

  it('is in the track at the next visit, also when it was never stored before', async () => {
    const [stored, fresh] = [track('Stored'), track('Never stored')];
    await saveTrack(stored, null, '');
    expect(keepLastChange({ ...stored, title: 'Changed' }, 1)).toBe(true);
    nextPage('a');
    expect(keepLastChange(fresh, null)).toBe(true);
    expect(await bringLastChanges(picture)).toEqual([]);
    expect((await listTracks()).map((t) => [t.title, t.revision, t.picture]).sort()).toEqual([['Changed', 2, '<svg/>'], ['Never stored', 1, '<svg/>']]);
    expect(localStorage).toHaveLength(0);
  });

  it('is not needed any more once it was saved', async () => {
    keepLastChange(track('One'), null);
    nextPage('a');
    keepLastChange(track('Two'), null);
    dropLastChange();
    await bringLastChanges(picture);
    expect((await listTracks()).map((t) => t.title)).toEqual(['One']);
  });

  it('is kept twice when the same track was open in two tabs', async () => {
    const doc = track('One');
    await saveTrack(doc, null, '');
    keepLastChange({ ...doc, title: 'Left' }, 1);
    nextPage('a');
    keepLastChange({ ...doc, title: 'Right' }, 1);
    expect(await bringLastChanges(picture)).toHaveLength(1);
    expect((await listTracks()).map((t) => t.title).sort()).toEqual(['Left', 'Right (copy)']);
  });

  it('is not doubled when the page managed to save it after all', async () => {
    const doc = track('One');
    await saveTrack(doc, null, '');
    keepLastChange({ ...doc, title: 'Two' }, 1);
    await saveTrack({ ...doc, title: 'Two', updatedAt: '2030-01-01T00:00:00.000Z' }, 1, '');
    expect(await bringLastChanges(picture)).toEqual([]);
    expect((await listTracks()).map((t) => t.title)).toEqual(['Two']);
  });

  it('never writes over what another tab has saved since', async () => {
    const doc = track('One');
    await saveTrack(doc, null, '');
    keepLastChange({ ...doc, title: 'Mine' }, 1);
    await saveTrack({ ...doc, title: 'Theirs' }, 1, '');
    expect(await bringLastChanges(picture)).toEqual([expect.stringContaining('“Mine (copy)”')]);
    expect((await listTracks()).map((t) => t.title).sort()).toEqual(['Mine (copy)', 'Theirs']);
    expect(await bringLastChanges(picture)).toEqual([]);
  });

  it('is left out when it is damaged, and refused when there is no room', async () => {
    localStorage.setItem('trackforge-last-change-x', '{"doc":{"id"');
    localStorage.setItem('trackforge-last-change-y', JSON.stringify({ doc: { format: 'other' } }));
    expect(await bringLastChanges(picture)).toEqual([]);
    expect(localStorage).toHaveLength(0);
    const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(keepLastChange(track('One'), null)).toBe(false);
    full.mockRestore();
  });
});

describe('the bin', () => {
  it('keeps tracks until they are taken out or too old', async () => {
    const [a, b] = [track('A'), track('B')];
    await saveTrack(a, null, '');
    await saveTrack(b, null, '');
    await moveToBin(a.id);
    expect((await listTracks()).find((t) => t.id === a.id)!.deletedAt).toBeDefined();
    await takeFromBin(a.id);
    expect((await listTracks()).every((t) => !t.deletedAt)).toBe(true);
    await moveToBin(a.id);
    await emptyOldBin();
    expect(await listTracks()).toHaveLength(2);
    await emptyOldBin(new Date(Date.now() + 31 * 86_400_000));
    expect((await listTracks()).map((t) => t.title)).toEqual(['B']);
    expect(await loadTrack(a.id)).toBeNull();
  });

  it('takes versions along when a track is deleted for good', async () => {
    const doc = track('A');
    await saveTrack(doc, null, '');
    await addVersion(doc, '', 'first');
    await deleteForGood([doc.id]);
    expect(await listVersions(doc.id)).toEqual([]);
  });
});

describe('versions', () => {
  it('keep named ones, and only the newest automatic ones', async () => {
    const doc = track('A');
    const at = (i: number) => new Date(Date.UTC(2026, 0, 1, 0, i));
    await addVersion(doc, '', 'Before the event', at(0));
    for (let i = 1; i <= AUTOMATIC_VERSIONS + 5; i++) await addVersion({ ...doc, updatedAt: at(i).toISOString() }, '', undefined, at(i));
    const versions = await listVersions(doc.id);
    expect(versions).toHaveLength(AUTOMATIC_VERSIONS + 1);
    expect(versions[versions.length - 1].name).toBe('Before the event');
    expect((await loadVersion(versions[0].id))!.updatedAt).toBe(at(AUTOMATIC_VERSIONS + 5).toISOString());
    await deleteVersion(versions[0].id);
    expect(await loadVersion(versions[0].id)).toBeNull();
  });

  it('are not repeated when nothing changed', async () => {
    const doc = track('A');
    await addVersion(doc, '');
    await addVersion(doc, '');
    expect(await listVersions(doc.id)).toHaveLength(1);
  });
});

describe('copies and backups', () => {
  it('a copy is independent', async () => {
    const doc = track('A');
    await saveTrack(doc, null, 'p');
    const id = (await duplicateTrack(doc.id))!;
    expect((await loadTrack(id))!.doc).toMatchObject({ title: 'A (copy)', elements: doc.elements });
    expect(id).not.toBe(doc.id);
  });

  it('a backup brings everything back, and never replaces anything', async () => {
    const [a, b] = [track('A'), track('B')];
    await saveTrack(a, null, '');
    await saveTrack(b, null, '');
    const { text, count } = await makeBackup();
    expect(count).toBe(2);
    await deleteDatabase();
    const backup: unknown = JSON.parse(text);
    if (!isBackup(backup)) throw new Error('not a backup');
    expect(await restoreBackup(backup, () => '')).toEqual({ added: 2, same: 0, unreadable: 0 });
    await saveTrack({ ...a, title: 'A, changed', updatedAt: new Date(Date.now() + 1000).toISOString() }, 1, '');
    expect(await restoreBackup({ tracks: [...backup.tracks, { bad: true }] }, () => '')).toEqual({ added: 1, same: 1, unreadable: 1 });
    expect((await listTracks()).map((t) => t.title).sort()).toEqual(['A (from backup)', 'A, changed', 'B']);
  });
});

describe('links', () => {
  it('carry the whole track behind the #', async () => {
    const doc = track('Shared – ü');
    const { url, without } = await shareLink(doc, 'https://example.org/studio/#old');
    expect(url.startsWith('https://example.org/studio/#track=')).toBe(true);
    expect(without).toBe(0);
    const { hash } = new URL(url);
    expect(hasSharedTrack(hash)).toBe(true);
    const read = await readSharedTrack(hash);
    expect(read.ok && read.doc).toEqual(doc);
  });

  it('are short enough to send for an ordinary track', async () => {
    expect((await shareLink(track('x'), 'https://example.org/studio/')).url.length).toBeLessThan(2000);
  });

  it('that are cut off or hostile are refused', async () => {
    const { url } = await shareLink(track('x'), 'https://example.org/');
    const { hash } = new URL(url);
    expect((await readSharedTrack(hash.slice(0, -40))).ok).toBe(false);
    expect((await readSharedTrack('#track=%3Cscript%3E')).ok).toBe(false);
    const bomb = new Response(new Blob([new Uint8Array(20_000_000)]).stream().pipeThrough(new CompressionStream('deflate-raw')));
    const packed = Buffer.from(await bomb.arrayBuffer()).toString('base64url');
    expect(packed.length).toBeLessThan(40_000);
    const read = await readSharedTrack(`#track=${packed}`);
    expect(read.ok ? '' : read.error).toContain('too large');
  });
});

describe('settings', () => {
  it('survive nonsense', () => {
    localStorage.setItem('trackforge.settings', '{"theme":"pink","gridMm":-5,"showGrid":false,"extra":1}');
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, showGrid: false });
    localStorage.setItem('trackforge.settings', '{');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    saveSettings({ ...DEFAULT_SETTINGS, unit: 'in' });
    expect(loadSettings().unit).toBe('in');
  });
});

it('deleting everything leaves nothing behind', async () => {
  await saveTrack(track('A'), null, '');
  saveSettings(DEFAULT_SETTINGS);
  localStorage.setItem('another-app', 'x');
  await deleteEverything();
  expect(await listTracks()).toEqual([]);
  expect(localStorage.length).toBe(1);
});
