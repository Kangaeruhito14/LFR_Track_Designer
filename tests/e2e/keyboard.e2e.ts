/** Everything has to work without a mouse, too. */
import type { Page } from 'puppeteer-core';
import { expect, it } from 'vitest';
import type { ComponentElement } from '@/core/document/types';
import { drawn, emptyBoard, keys, saved, says, visit } from './browser';

/** Presses Tab until the focus is on something that fits, as somebody without a mouse has to. */
async function tabTo(page: Page, selector: string, text = '', key: 'Tab' | 'ArrowDown' = 'Tab'): Promise<void> {
  for (let i = 0; i < 90; i++) {
    if (await page.evaluate((s, t) => { const a = document.activeElement as HTMLElement; return a.matches(s) && a.innerText.trim().startsWith(t); }, selector, text)) return;
    await page.keyboard.press(key);
  }
  throw new Error(`Tab never reaches ${selector} ${text}`);
}
const onlyPart = async (page: Page): Promise<ComponentElement> => (await saved(page)).elements[0] as ComponentElement;
const active = (page: Page): Promise<string> => page.evaluate(() => (document.activeElement as HTMLElement).innerText.trim().split('\n')[0]);

it('starts a track, puts a part on the board, and moves it', async () => {
  const page = await visit('/studio/');
  await page.waitForSelector('.board-choice');
  await tabTo(page, '.board-choice');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.board-edge');
  await tabTo(page, '.tile', 'U-turn');
  await page.keyboard.press('Enter');
  const part = await onlyPart(page);
  expect(part.kind).toBe('uturn');
  await keys(page, 'ArrowRight');
  await keys(page, 'Shift+ArrowDown');
  const moved = await onlyPart(page);
  expect([moved.x - part.x, moved.y - part.y].map((v) => Math.round(v * 1000) / 1000)).toEqual([1, 10]);
});

it('menus open, change and close with the arrow keys and Escape', async () => {
  const page = await visit('/studio/?template=desk-track');
  await page.waitForSelector('.board-edge');
  await tabTo(page, '[data-menu]', 'File');
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector('[role=menu]');
  expect(await active(page)).toMatch(/^New/);
  await page.keyboard.press('ArrowDown');
  expect(await active(page)).toMatch(/^Open/);
  await page.keyboard.press('ArrowRight');
  await drawn(page);
  expect(await page.$eval('[role=menu]', (m) => m.getAttribute('aria-label'))).toBe('Edit');
  await page.keyboard.press('Escape');
  await drawn(page);
  expect([await page.$('[role=menu]'), await active(page)]).toEqual([null, 'Edit']);
  // A window that was opened from a menu leads back to that menu.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector('[role=menu]');
  await tabTo(page, '.menu-item', 'Export', 'ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  expect(await active(page)).toBe('File');
});

it('the arrow keys go from one tab of a panel to the next', async () => {
  const page = await visit('/studio/?template=desk-track');
  await page.waitForSelector('.board-edge');
  await tabTo(page, '[role=tab]', 'Properties');
  await page.keyboard.press('ArrowRight');
  await drawn(page);
  expect([await active(page), await page.$eval('.panel', (p) => p.getAttribute('aria-label'))]).toEqual(['Checks', 'Checks']);
});

it('the search finds commands and parts', async () => {
  const page = await visit('/studio/');
  const board = await emptyBoard(page);
  await keys(page, 'Control+k');
  await page.keyboard.type('spir');
  await page.keyboard.press('Enter');
  await board.click(1200, 600);
  expect((await saved(page)).elements).toMatchObject([{ type: 'component', kind: 'spiral' }]);
  await keys(page, 'Control+k');
  await page.keyboard.type('print');
  await page.keyboard.press('Enter');
  await says(page, 'dialog[open] h2', /^Print$/);
});

it('a window keeps the focus while it is open, and gives it back', async () => {
  const page = await visit('/studio/?template=desk-track');
  await page.waitForSelector('.board-edge');
  await tabTo(page, '.top .btn', 'Share');
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog[open] .share-link');
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement === document.body || document.activeElement!.closest('dialog[open]') !== null)).toBe(true);
  }
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  expect(await active(page)).toBe('Share');
});

it('the list of keys is there, and the keys do what it says', async () => {
  const page = await visit('/studio/');
  await emptyBoard(page);
  await keys(page, '?');
  await says(page, 'dialog[open]', /Draw line/);
  await keys(page, 'Escape');
  for (const [key, tool] of [['a', 'Edit points'], ['p', 'Draw line'], ['c', 'Connect ends'], ['b', 'Draw area'], ['t', 'Text'], ['m', 'Measure'], ['h', 'Move view'], ['v', 'Select']]) {
    await keys(page, key);
    expect(await page.$eval('.tools [aria-pressed=true]', (b) => b.getAttribute('aria-label')), key).toBe(tool);
  }
  const shown = async (selector: string) => (await page.$(selector)) !== null;
  await keys(page, 'Control+\\');
  expect([await shown('.side'), await shown('.panel')]).toEqual([false, false]);
  await keys(page, 'Control+\\');
  expect([await shown('.side'), await shown('.panel')]).toEqual([true, true]);
});

it('a page can be read from its first link on', async () => {
  const page = await visit('/');
  await page.keyboard.press('Tab');
  expect(await active(page)).toMatch(/^Skip/i);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement!.closest('main') !== null)).toBe(true);
});
