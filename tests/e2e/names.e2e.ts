/** The names of icons, and short explanations: for the mouse, for the keyboard, and not for a finger. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'puppeteer-core';
import { describe, expect, it, vi } from 'vitest';
import { writeDocument } from '@/core/document/parse';
import { findTemplate } from '@/templates';
import { FIREFOX, PHONE, by, choose, chooseFile, drawn, keys, opened, pause, press, visit } from './browser';

/** What the tag says now, a name and its key, or nothing. */
const shown = (page: Page): Promise<string | null> => page.evaluate(() => {
  const tag = document.querySelector('.tip:popover-open');
  return tag && [...tag.children].map((e) => e.textContent).join(' ').trim();
});
const says = (page: Page, words: string | null): Promise<void> => vi.waitFor(async () => expect(await shown(page)).toBe(words), { timeout: 5000 });

/** The middle of a control. */
async function middle(page: Page, name: string): Promise<[number, number]> {
  const box = await (await page.waitForSelector(by('button', name)))!.boundingBox();
  return [box!.x + box!.width / 2, box!.y + box!.height / 2];
}

/** Rests on everything that has a name or an explanation, and collects what somebody could not read. */
async function rest(page: Page, where: string, wrong: Set<string>): Promise<number> {
  let seen = 0;
  for (const control of await page.$$('[data-tip]')) {
    const at = await control.evaluate(async (e) => {
      const middle = () => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
      const isThere = ({ x, y }: { x: number; y: number }) => e.contains(document.elementFromPoint(x, y));
      if (!e.checkVisibility()) return null;
      if (!isThere(middle())) {
        e.scrollIntoView({ block: 'start', behavior: 'instant' });
        // Browsers report the scrolling with the next frame, and a list that moves takes the name away again.
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      }
      return isThere(middle()) ? middle() : null;
    });
    if (!at) continue;
    seen++;
    await page.mouse.move(at.x, at.y);
    const words = await control.evaluate((e) => [(e as HTMLElement).dataset.tip, (e as HTMLElement).dataset.tipKeys].join(' ').trim());
    const problem = await says(page, words).then(() => control.evaluate((e) => {
      const tag = document.querySelector('.tip:popover-open')!;
      const [a, b, { clientWidth, clientHeight }] = [tag.getBoundingClientRect(), e.getBoundingClientRect(), document.documentElement];
      if (a.left < 0 || a.top < 0 || a.right > clientWidth || a.bottom > clientHeight) return 'leaves the window';
      if (tag.scrollWidth > tag.clientWidth || tag.scrollHeight > tag.clientHeight) return 'is cut off';
      return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top ? 'lies on what it names' : null;
    }), () => 'does not come');
    if (problem) wrong.add(`${where}: “${words}” ${problem}`);
  }
  return seen;
}

describe('every name can be read whole', () => {
  it('on the board and in the panels', async () => {
    const page = await visit('/studio/?template=valley-run');
    await opened(page);
    const wrong = new Set<string>();
    const seen = [await rest(page, 'library', wrong)];
    await press(page, 'Layers', 'tab');
    await press(page, 'Test drive');
    await page.waitForSelector('.verdict');
    seen.push(await rest(page, 'layers and drive', wrong));
    await press(page, 'Properties', 'tab');
    await keys(page, 'Control+a');
    seen.push(await rest(page, 'several things', wrong));
    expect([...wrong]).toEqual([]);
    expect(Math.min(...seen)).toBeGreaterThan(20);
  });

  it('in windows, which lie above everything else', async () => {
    const page = await visit('/studio/?template=desk-track');
    await opened(page);
    const wrong = new Set<string>();
    for (const [menu, entry] of [['Track', 'Board size…'], ['Track', 'Edit rule limits…'], ['File', 'Print…']]) {
      await press(page, menu, 'menuitem');
      await choose(page, entry);
      await page.waitForSelector('dialog[open]');
      expect(await rest(page, entry, wrong)).toBeGreaterThan(0);
      await keys(page, 'Escape');
      await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    }
    expect([...wrong]).toEqual([]);

    // The tag belongs to the page, the window lies on top of the page, and still the tag is what one sees.
    await press(page, 'Help', 'menuitem');
    await choose(page, 'Keyboard shortcuts');
    await page.mouse.move(...await middle(page, 'Close'));
    await says(page, 'Close');
    const clip = await page.$eval('.tip', (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; });
    const picture = async () => { await pause(200); return Buffer.from(await page.screenshot({ clip, captureBeyondViewport: false })).toString('base64'); };
    const withTag = await picture();
    await page.mouse.move(5, 5);
    await says(page, null);
    expect(await picture()).not.toBe(withTag);
  });

  it('beside the saved tracks', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'trackforge-')), 'names.trackforge');
    writeFileSync(path, writeDocument(findTemplate('desk-track')!.build()));
    const page = await visit('/tracks/');
    await chooseFile(page, () => press(page, 'Add files'), path);
    await page.waitForSelector('.track');
    const wrong = new Set<string>();
    expect(await rest(page, 'My tracks', wrong)).toBeGreaterThan(3);
    expect([...wrong]).toEqual([]);
  });
});

it('a name comes after a moment, the next one at once, and a press takes it away', async () => {
  const page = await visit('/studio/?template=desk-track');
  await opened(page);
  await page.evaluate(() => {
    let arrived = 0;
    addEventListener('pointerover', () => { arrived = performance.now(); }, true);
    document.querySelector('.tip')!.addEventListener('beforetoggle', () => Object.assign(window, { waited: performance.now() - arrived }), { once: true });
  });
  const [x, y] = await middle(page, 'Select');
  await page.mouse.move(x, y);
  await says(page, 'Select V');
  expect(await page.evaluate(() => (window as unknown as { waited: number }).waited)).toBeGreaterThan(400);
  const [px, py] = await middle(page, 'Draw line');
  await page.mouse.move(px, py);
  await drawn(page);
  expect(await shown(page)).toBe('Draw line P');

  await page.mouse.down();
  await page.mouse.up();
  await says(page, null);
  // Not again before the pointer has been somewhere else.
  await page.mouse.move(px + 3, py + 3);
  await pause(700);
  expect(await shown(page)).toBe(null);
  await page.mouse.move(x, y);
  await says(page, 'Select V');

  // Somebody who enlarges a part of the screen can go and read it. A little further away it is gone.
  const box = await page.$eval('.tip', (e) => { const b = e.getBoundingClientRect(); return { x: b.right - 3, y: b.y + b.height / 2 }; });
  await page.mouse.move(box.x, box.y);
  await drawn(page);
  expect(await shown(page)).toBe('Select V');
  await page.mouse.move(box.x + 60, box.y + 60);
  await says(page, null);
});

it('with the keyboard, a name comes with the focus', async () => {
  const page = await visit('/studio/?template=desk-track');
  await opened(page);
  await page.focus(by('button', 'Select'));
  await page.keyboard.press('Tab');
  await says(page, 'Edit points A');
  await page.keyboard.press('Escape');
  await says(page, null);

  // A list that has to scroll first does not take the name away again.
  await press(page, 'Layers', 'tab');
  await page.$eval('.side .panel-body', (e) => { (e as HTMLElement).style.maxHeight = '60px'; });
  await page.focus('.side .row .icon-btn');
  await page.keyboard.press('Tab');
  await pause(300);
  expect(await shown(page)).toMatch(/^Hide /);
});

it('a name follows what it belongs to', async () => {
  const page = await visit('/studio/?template=desk-track');
  await opened(page);
  await press(page, 'Test drive');
  await page.waitForSelector('.verdict');
  await page.mouse.move(...await middle(page, 'Pause'));
  await says(page, 'Pause');
  // Pressed in another way than with this pointer, as voice control does it.
  await page.$eval('[aria-label="Pause"]', (e) => (e as HTMLElement).click());
  await says(page, 'Play');
  await page.$eval('.panel [aria-label="Close the panel"]', (e) => (e as HTMLElement).click());
  await says(page, null);
});

// Firefox cannot be told that it is used with a finger.
it.skipIf(FIREFOX)('a finger gets no names, because nothing takes them away again', async () => {
  const page = await visit('/studio/?template=desk-track', PHONE);
  await opened(page);
  await page.tap(by('button', 'Draw line'));
  await pause(700);
  expect(await shown(page)).toBe(null);
});
