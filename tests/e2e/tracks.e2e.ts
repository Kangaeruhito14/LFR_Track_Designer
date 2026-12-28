/** The page with the saved tracks: names, order, the bin, backups, and the way to delete everything. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import { writeDocument } from '@/core/document/parse';
import { TEMPLATES, findTemplate } from '@/templates';
import { by, chooseFile, click, download, follow, opened, press, saved, says, textOf, visit } from './browser';

/** Track files as somebody would have downloaded them. */
const files = (ids: readonly string[]): string[] => {
  const folder = mkdtempSync(join(tmpdir(), 'trackforge-'));
  return ids.map((id) => {
    const path = join(folder, `${id}.trackforge`);
    writeFileSync(path, writeDocument(findTemplate(id)!.build()));
    return path;
  });
};
const names = (page: Page): Promise<string[]> => page.$$eval('.track h2', (all) => all.map((h) => (h as HTMLElement).innerText));
const shows = async (page: Page, expected: readonly string[]): Promise<void> => {
  const wanted = [...expected].sort();
  await page.waitForFunction((all) => JSON.stringify([...document.querySelectorAll<HTMLElement>('.track h2')].map((h) => h.innerText).sort()) === all, { timeout: 8000 }, JSON.stringify(wanted)).catch(() => undefined);
  expect((await names(page)).sort()).toEqual(wanted);
};
const withTracks = async (ids: readonly string[]): Promise<Page> => {
  const page = await visit('/tracks/');
  await chooseFile(page, () => press(page, 'Add files'), ...files(ids));
  await shows(page, ids.map((id) => findTemplate(id)!.name));
  return page;
};
const act = (page: Page, what: string, name: string): Promise<void> => press(page, `${what}: ${name}`);

it('renames, copies and downloads a track', async () => {
  const page = await withTracks(['valley-run', 'first-sprint']);
  await act(page, 'Rename', 'Valley run');
  await page.evaluate(() => {
    const seen = new Set<string>();
    Object.assign(window, { seen });
    new MutationObserver(() => { for (const h of document.querySelectorAll('.track h2')) seen.add(h.textContent!); }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await page.keyboard.type('Final 2027');
  await page.keyboard.press('Enter');
  await shows(page, ['Final 2027', 'First sprint']);
  // The old name does not come back for a moment while the new one is stored.
  expect(await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen].sort())).toEqual(['Final 2027', 'First sprint']);
  await act(page, 'Rename', 'Final 2027');
  await page.keyboard.type('Changed my mind');
  await page.keyboard.press('Escape');
  await shows(page, ['Final 2027', 'First sprint']);
  await act(page, 'Duplicate', 'First sprint');
  await shows(page, ['Final 2027', 'First sprint', 'First sprint (copy)']);
  const file = await download(page, () => act(page, 'Download track file', 'Final 2027'));
  expect([file.name, JSON.parse(file.data.toString()).title]).toEqual(['Final 2027.trackforge', 'Final 2027']);
});

it('finds and sorts, once there are many', async () => {
  const page = await withTracks(TEMPLATES.map((t) => t.id));
  const order = async (by: string) => { await page.select('.list-bar select', by); return names(page); };
  expect(await order('name')).toEqual(TEMPLATES.map((t) => t.name).sort((a, b) => a.localeCompare(b)));
  expect((await order('size'))[0]).toBe('Robotrace practice');
  await page.type('.find input', 'line');
  await shows(page, TEMPLATES.map((t) => t.name).filter((n) => /line/i.test(n)));
  await page.type('.find input', 'zzz');
  await says(page, '.nothing', /^No track has this name\.$/);
});

describe('the bin', () => {
  it('gives tracks back, and only deletes them for good after a question that begins at Cancel', async () => {
    const page = await withTracks(['desk-track', 'training-oval']);
    await act(page, 'Move to the bin', 'Desk track');
    await shows(page, ['Training oval']);
    await press(page, 'Put back');
    await shows(page, ['Desk track', 'Training oval']);
    await act(page, 'Move to the bin', 'Desk track');
    await act(page, 'Move to the bin', 'Training oval');
    await click(page, '.places button:last-child');
    await shows(page, ['Desk track', 'Training oval']);
    await act(page, 'Delete for good', 'Desk track');
    expect(await textOf(page, 'dialog[open] h2')).toBe('Delete “Desk track” for good?');
    await page.keyboard.press('Enter');
    await shows(page, ['Desk track', 'Training oval']);
    await act(page, 'Delete for good', 'Desk track');
    await press(page, 'Delete for good');
    await shows(page, ['Training oval']);
    await act(page, 'Put back', 'Training oval');
    await says(page, '.nothing', /^The bin is empty\.$/);
  });
});

it('a backup brings everything to another browser, and nothing twice', async () => {
  const ids = ['valley-run', 'rescue-line', 'desk-track'];
  const all = ids.map((id) => findTemplate(id)!.name);
  const page = await withTracks(ids);
  const backup = await download(page, () => press(page, 'Download a backup'));
  expect(backup.name).toMatch(/^TrackForge backup \d{4}-\d\d-\d\d\.json$/);
  const other = await visit('/tracks/');
  await other.waitForSelector('.nothing');
  await chooseFile(other, () => press(other, 'Read a backup'), backup.path);
  await shows(other, all);
  await chooseFile(other, () => press(other, 'Read a backup'), backup.path);
  await says(other, '.toast', /3 tracks of .* were here already/);
  await shows(other, all);
  await follow(other, '::-p-xpath(//h2/a[text()="Rescue line drill"])');
  await opened(other);
  expect((await saved(other)).elements.length).toBeGreaterThan(3);
});

it('says why a file cannot be added, and adds the others', async () => {
  const page = await visit('/tracks/');
  const folder = mkdtempSync(join(tmpdir(), 'trackforge-'));
  const [drawing, broken] = ['drawing.svg', 'broken.trackforge'].map((f) => join(folder, f));
  writeFileSync(drawing, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0H10"/></svg>');
  writeFileSync(broken, '{"format":');
  await chooseFile(page, () => press(page, 'Add files'), drawing, broken, ...files(['desk-track']));
  await shows(page, ['Desk track']);
  await says(page, '.toast', /1 track added\..*“drawing\.svg” is a drawing.*“broken\.trackforge”/s);
});

it('an open studio follows, and deleting everything really empties the browser', async () => {
  const page = await withTracks(['desk-track']);
  const studio = await visit(await page.$eval('.track h2 a', (a) => a.getAttribute('href')!), { beside: page });
  await opened(studio);
  await page.bringToFront();
  await act(page, 'Rename', 'Desk track');
  await page.keyboard.type('Wall track');
  await page.keyboard.press('Enter');
  await studio.bringToFront();
  await studio.waitForFunction(() => document.title.startsWith('Wall track'));
  await studio.close();
  await page.bringToFront();
  await press(page, 'Delete everything…');
  expect(await page.$(by('button', 'Cancel'))).not.toBeNull();
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.locator(by('button', 'Delete everything')).click()]);
  await says(page, '.nothing', /No tracks yet/);
  expect(await page.evaluate(async () => {
    const kept: Record<string, number> = {};
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((resolve) => { const r = indexedDB.open(name!); r.onsuccess = () => resolve(r.result); });
      for (const store of db.objectStoreNames) kept[store] = await new Promise<number>((resolve) => { const r = db.transaction(store).objectStore(store).count(); r.onsuccess = () => resolve(r.result); });
      db.close();
    }
    return { rows: Object.values(kept).reduce((a, b) => a + b, 0), settings: localStorage.length, cookies: document.cookie };
  })).toEqual({ rows: 0, settings: 0, cookies: '' });
});
