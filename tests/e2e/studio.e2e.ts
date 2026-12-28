/** Every panel and every window of the studio: controls have names, texts have contrast, by day and by night. */
import type { Page } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import { FIREFOX, PHONE, boardOf, choose, click, drawn, keys, opened, press, visit } from './browser';
import { badScrolling, hardToRead, nameless, tooSmall } from './reading';

const WINDOWS: readonly (readonly [menu: string, entry: string])[] = [
  ['File', 'New track…'], ['File', 'Versions…'], ['File', 'Share as a link…'], ['File', 'Export…'], ['File', 'Print…'],
  ['Track', 'Board size…'], ['Track', 'Edit rule limits…'], ['Help', 'Keyboard shortcuts'], ['Help', 'Search commands…'],
];

/** What is wrong, and the first place where it was seen. */
class Findings {
  private readonly found = new Map<string, string>();
  async look(page: Page, where: string): Promise<void> {
    await drawn(page);
    for (const check of [hardToRead, nameless, tooSmall, badScrolling]) {
      for (const wrong of await check(page)) if (!this.found.has(wrong)) this.found.set(wrong, where);
    }
  }
  get list(): string[] {
    return [...this.found].map(([what, where]) => `${where}: ${what}`);
  }
}

describe.each([['light', false], ...(FIREFOX ? [] : [['dark', true] as const])] as const)('in the %s theme', (_name, dark) => {
  it('panels', async () => {
    const page = await visit('/studio/?template=valley-run', { dark });
    const board = await boardOf(page, 2400);
    const found = new Findings();
    await found.look(page, 'board');
    for (const name of ['Layers', 'Checks', 'Drive']) {
      await press(page, name, 'tab');
      await found.look(page, name);
    }
    await press(page, 'Test drive');
    await page.waitForSelector('.verdict');
    await found.look(page, 'after the test drive');
    await press(page, 'Properties', 'tab');
    await keys(page, 'Control+a');
    await found.look(page, 'several things');
    // The first button under "Select only".
    await click(page, '.panel .btn:has(small)');
    await found.look(page, 'several of one kind');
    for (const key of ['p', 'a', 'c', 'm']) {
      await keys(page, key);
      await board.click(300, 300);
      await found.look(page, `tool ${key}`);
      await keys(page, 'Escape');
    }
    expect(found.list).toEqual([]);
  });

  it('windows', async () => {
    // By night on a small screen, where most of them have to scroll.
    const page = await visit('/studio/?template=desk-track', { dark, height: dark ? 560 : 850 });
    await opened(page);
    const found = new Findings();
    for (const [menu, entry] of WINDOWS) {
      await press(page, menu, 'menuitem');
      await choose(page, entry);
      await page.waitForSelector('dialog[open]');
      await found.look(page, entry);
      await keys(page, 'Escape');
      await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    }
    await keys(page, 'Control+a');
    await press(page, 'Edit', 'menuitem');
    await choose(page, 'Save to My parts…');
    await page.waitForSelector('.part-new');
    await found.look(page, 'Save to My parts…');
    await page.keyboard.press('Enter');
    await press(page, 'More for Part 1');
    await found.look(page, 'the library with a part of my own');
    await choose(page, 'Rename');
    await found.look(page, 'a part that gets another name');
    expect(found.list).toEqual([]);
  });
});

// Smaller windows hide words to save room. Whoever hears the page still needs them. Only Chrome can be asked for names.
it.skipIf(FIREFOX)('every control keeps its name in a smaller window', async () => {
  const found = new Set<string>();
  for (const size of [{ width: 1200 }, { width: 1000 }, { width: 850 }, PHONE]) {
    const page = await visit('/studio/?template=desk-track', size);
    await opened(page);
    for (const n of await nameless(page)) found.add(`${size.width} px: ${n}`);
  }
  expect([...found]).toEqual([]);
});

// Firefox cannot be told that it is used with a finger.
it.skipIf(FIREFOX)('on a phone, everything is large enough for a finger', async () => {
  const page = await visit('/studio/?template=desk-track', PHONE);
  await opened(page);
  expect(await tooSmall(page, 40)).toEqual([]);
});
