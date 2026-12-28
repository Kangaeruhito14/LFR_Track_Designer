/** What happens to a track between two visits, and when it is open twice. */
import type { Page } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import type { TrackDocument } from '@/core/document/types';
import { choose, click, download, fill, keys, opened, pause, press, saved, says, site, textOf, visit } from './browser';

const nudge = async (page: Page): Promise<void> => {
  await opened(page);
  await keys(page, 'Control+a');
  await keys(page, 'ArrowRight');
};
/** The place of the first line, which every nudge moves by one millimetre. */
const placeOf = (doc: TrackDocument): number => {
  const line = doc.elements.find((e) => e.type === 'path');
  return line!.type === 'path' ? line!.shape.nodes[0].x : NaN;
};
const stored = async (page: Page): Promise<string[]> => {
  const list = await visit('/tracks/', { beside: page });
  await list.waitForSelector('.tracks[aria-busy=false]');
  return list.$$eval('.track h2', (all) => all.map((h) => (h as HTMLElement).innerText));
};
const drawnTrack = async (): Promise<Page> => {
  const page = await visit('/studio/?template=desk-track');
  await nudge(page);
  await saved(page);
  return page;
};

describe('saving', () => {
  it('begins with the first change, and the track is there after a reload', async () => {
    const page = await visit('/studio/?template=desk-track');
    await opened(page);
    expect(await textOf(page, '.save-state')).toBe('Not saved yet');
    expect(await stored(page)).toEqual([]);
    await page.bringToFront();
    await nudge(page);
    const before = await saved(page);
    await page.reload();
    await opened(page);
    expect(await saved(page)).toEqual(before);
    expect(await page.title()).toMatch(/^Desk track/);
    expect(await stored(page)).toEqual(['Desk track']);
  });

  it('is not too late for somebody who leaves right after a change', async () => {
    const page = await drawnTrack();
    const [before, address] = [placeOf(await saved(page)), page.url()];
    // Nothing will be lost, so nobody has to be asked.
    page.on('dialog', (d) => { expect.soft(d.type()).toBe('no question'); void d.accept(); });
    await page.keyboard.press('ArrowRight');
    await page.goto(`${site.address}/terms/`);
    await page.goto(address);
    await opened(page);
    expect(placeOf(await saved(page)) - before).toBeCloseTo(1, 6);
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('last-change')))).toEqual([]);
  });

  it('is not too late for the very first change either', async () => {
    const page = await visit('/studio/?template=desk-track');
    await nudge(page);
    await page.goto(`${site.address}/tracks/`);
    await page.waitForSelector('.tracks[aria-busy=false]');
    expect(await page.$$eval('.track h2', (all) => all.map((h) => (h as HTMLElement).innerText))).toEqual(['Desk track']);
  });

  it('says when the browser cannot store anything, and offers the file instead', async () => {
    const page = await visit('/terms/');
    await page.evaluateOnNewDocument(() => Object.defineProperty(window, 'indexedDB', { get: () => undefined }));
    await page.goto(`${site.address}/studio/?template=desk-track`);
    await nudge(page);
    await says(page, '.save-state', /^Cannot be saved here$/);
    // The notice stays where it is while the person goes on.
    const notice = (await page.$('.notice'))!;
    await keys(page, 'ArrowRight');
    await pause(1000);
    expect(await notice.evaluate((e) => e.isConnected)).toBe(true);
    const file = await download(page, () => press(page, 'Download the track'));
    expect(JSON.parse(file.data.toString()).title).toBe('Desk track');
    const asked = new Promise<string>((done) => page.on('dialog', (d) => { done(d.type()); void d.accept(); }));
    await page.goto(`${site.address}/terms/`);
    expect(await asked).toBe('beforeunload');
  });
});

it('versions that cannot be read are not called missing, and a name that was not saved is not lost', async () => {
  const page = await drawnTrack();
  await page.evaluate(() => {
    const real = IDBObjectStore.prototype.index;
    IDBObjectStore.prototype.index = function (name) {
      if (this.name === 'versions') throw new Error('The disk is full of holes.');
      return real.call(this, name);
    };
  });
  await press(page, 'File', 'menuitem');
  await choose(page, 'Versions…');
  await says(page, 'dialog', /could not be read/);
  expect(await textOf(page, 'dialog')).not.toContain('no versions');
  await page.type('.version-new input', 'Before the race');
  await press(page, 'Save this version');
  await says(page, '.toast', /The disk is full of holes/);
  expect(await page.$eval('.version-new input', (e) => (e as HTMLInputElement).value)).toBe('Before the race');
});

it('a version brings an earlier state back, and undo brings the newer one back', async () => {
  const page = await drawnTrack();
  const before = await saved(page);
  await press(page, 'File', 'menuitem');
  await choose(page, 'Versions…');
  await page.type('.version-new input', 'Before the change');
  await press(page, 'Save this version');
  await says(page, '.versions li b', /^Before the change$/);
  await keys(page, 'Escape');
  await keys(page, 'Control+a');
  await keys(page, 'Delete');
  expect((await saved(page)).elements).toEqual([]);
  await press(page, 'File', 'menuitem');
  await choose(page, 'Versions…');
  await click(page, '::-p-xpath(//li[.//b[text()="Before the change"]]//button[contains(., "Go back to this")])');
  expect((await saved(page)).elements).toEqual(before.elements);
  await keys(page, 'Control+z');
  expect((await saved(page)).elements).toEqual([]);
});

describe('the same track in two tabs', () => {
  const twice = async (): Promise<[Page, Page]> => {
    const first = await drawnTrack();
    const second = await visit(first.url().slice(site.address.length), { beside: first });
    await opened(second);
    return [first, second];
  };

  it('shows in one what was done in the other', async () => {
    const [first, second] = await twice();
    await fill(second, 'Name of the track', 'Final 2027');
    await saved(second);
    await first.bringToFront();
    await first.waitForFunction(() => document.title.startsWith('Final 2027'));
    expect((await saved(first)).title).toBe('Final 2027');
  });

  /** Both tabs change the track before either of them can save it. */
  const atOnce = async (first: Page, second: Page): Promise<{ lost: Page; kept: Page }> => {
    await second.bringToFront();
    // As long as this goes on, nobody can write. So it does not matter how fast the two are.
    await second.evaluate(() => new Promise<void>((held) => {
      const opening = indexedDB.open('trackforge');
      opening.onsuccess = () => {
        const store = opening.result.transaction('documents', 'readwrite').objectStore('documents');
        const hold = (): void => {
          held();
          if ('free' in window) opening.result.close();
          else store.count().onsuccess = hold;
        };
        store.count().onsuccess = hold;
      };
    }));
    await second.keyboard.down('Control');
    await second.keyboard.press('a');
    await second.keyboard.up('Control');
    // Different changes, because two times the same one would be no conflict.
    await Promise.all([first.keyboard.press('ArrowRight'), second.keyboard.press('ArrowDown')]);
    const both = [first, second];
    await Promise.all(both.map((p) => p.waitForFunction(() => /^Saving/.test(document.querySelector('.save-state')!.textContent!), { polling: 'mutation', timeout: 8000 })));
    await second.evaluate(() => { Object.assign(window, { free: true }); });
    const lost = await Promise.any(both.map(async (p) => { await p.waitForSelector('.notice', { timeout: 8000 }); return p; }));
    return { lost, kept: both.find((p) => p !== lost)! };
  };

  it('never overwrites one with the other, and asks which to keep', async () => {
    const [first, second] = await twice();
    const before = placeOf(await saved(second));
    const { lost, kept } = await atOnce(first, second);
    await kept.bringToFront();
    expect(placeOf(await saved(kept)) - before).toBeCloseTo(kept === first ? 1 : 0, 6);
    await lost.bringToFront();
    expect(await textOf(lost, '.save-state')).toBe('Changed in another tab');
    await press(lost, 'Keep this one as a copy');
    expect((await saved(lost)).title).toBe('Desk track (copy)');
    expect((await stored(lost)).sort()).toEqual(['Desk track', 'Desk track (copy)']);
  });

  it('keeps the one on the screen when the other one is deleted before anybody chose', async () => {
    const [first, second] = await twice();
    const { lost } = await atOnce(first, second);
    const list = await visit('/tracks/', { beside: lost });
    await press(list, 'Move to the bin: Desk track');
    await click(list, '.places button:last-child');
    await press(list, 'Delete for good: Desk track');
    await press(list, 'Delete for good');
    await says(list, '.nothing', /^The bin is empty\.$/);
    await lost.bringToFront();
    await press(lost, 'Show the other one');
    await saved(lost);
    expect(await stored(lost)).toEqual(['Desk track']);
  });
});

it('the start window offers what was drawn last', async () => {
  const page = await drawnTrack();
  await page.goto(`${site.address}/studio/`);
  await click(page, '.cards-small .card');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  expect((await saved(page)).title).toBe('Desk track');
});
