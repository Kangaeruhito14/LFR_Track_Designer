/** Every page of the site: does it work, and can everybody read it? */
import type { Page } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import { FIREFOX, PAGES as ALL, PHONE, drawn, textOf, visit } from './browser';
import { hardToRead, nameless } from './reading';

/** The studio is one screen and not a page. It has tests of its own. */
const PAGES = ALL.filter((path) => path !== '/studio/');
/** Pages that only have words and pictures. */
const PLAIN = PAGES.filter((path) => path !== '/tracks/');

const tooWide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

describe.each(PAGES)('%s', (path) => {
  it('says what it is, and fits every screen', async () => {
    const [desktop, phone] = await Promise.all([visit(path), visit(path, PHONE)]);
    await Promise.all([desktop, phone].map(drawn));
    expect(await desktop.title()).toMatch(/\S.* · TrackForge$|^TrackForge/);
    expect(await desktop.$eval('meta[name=description]', (m) => m.getAttribute('content')!.length)).toBeGreaterThan(20);
    expect(await desktop.$$eval('h1', (all) => all.length)).toBe(1);
    expect([await tooWide(desktop), await tooWide(phone)]).toEqual([0, 0]);
    expect([await hardToRead(desktop), await hardToRead(phone)]).toEqual([[], []]);
    expect([await nameless(desktop), await nameless(phone)]).toEqual([[], []]);
  });

  it.skipIf(FIREFOX)('can be read by night', async () => {
    const page = await visit(path, { dark: true });
    await drawn(page);
    expect(await hardToRead(page)).toEqual([]);
  });
});

it.each(['/guide/', '/rulebooks/', '/templates/'])('%s never hides what has the focus', async (path) => {
  const page = await visit(path);
  // Backwards, so that the page scrolls up and the header comes from above.
  const hidden: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    hidden.push(...await page.evaluate(() => {
      const a = document.activeElement as HTMLElement;
      const b = a.getBoundingClientRect();
      const top = document.elementFromPoint(b.x + Math.min(b.width / 2, 20), b.y + Math.min(b.height / 2, 10));
      return a === document.body || (top && (a.contains(top) || top.contains(a))) ? [] : [a.innerText];
    }));
  }
  expect(hidden).toEqual([]);
});

describe.skipIf(FIREFOX)('without JavaScript', () => {
  it.each(PLAIN)('%s can be read', async (path) => {
    const page = await visit(path, { script: false });
    expect((await textOf(page, 'main')).length).toBeGreaterThan(300);
    expect(await hardToRead(page)).toEqual([]);
  });

  it('the studio and the list of tracks say what they need', async () => {
    expect(await textOf(await visit('/studio/', { script: false }), 'body')).toMatch(/JavaScript/);
    expect(await textOf(await visit('/tracks/', { script: false }), 'main')).toMatch(/JavaScript/);
  });
});
