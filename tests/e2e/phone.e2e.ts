/** The studio on a phone, with fingers instead of a mouse. */
import type { Page } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import type { ComponentElement } from '@/core/document/types';
import { PHONE, boardOf, by, drawn, pause, saved, says, visit } from './browser';

const tap = async (page: Page, selector: string): Promise<void> => {
  const target = await page.waitForSelector(selector, { visible: true, timeout: 8000 });
  await target!.tap();
  await drawn(page);
};
const tile = (name: string): string => `::-p-xpath(//button[contains(@class, "tile")][span[text()="${name}"]])`;

describe('on a phone', () => {
  it('a part goes where the finger touches the board', async () => {
    const page = await visit('/studio/', PHONE);
    await tap(page, '.board-choice');
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    await tap(page, by('button', 'Library'));
    await tap(page, tile('Straight'));
    const box = await page.$eval('.board-edge', (e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
    await page.touchscreen.tap(box.x, box.y);
    const { board, elements } = await saved(page);
    expect(elements).toMatchObject([{ type: 'component', kind: 'straight' }]);
    const { x, y } = elements[0] as ComponentElement;
    expect(Math.hypot(x - board.widthMm / 2, y - board.heightMm / 2)).toBeLessThan(20);
  });

  it('two fingers zoom and move the view', async () => {
    const page = await visit('/studio/?template=desk-track', PHONE);
    await page.waitForSelector('.board-edge');
    await drawn(page);
    const size = () => page.$eval('.board-edge', (e) => { const b = e.getBoundingClientRect(); return { w: b.width, x: b.x + b.width / 2 }; });
    const before = await size();
    const middle = { x: 195, y: 350 };
    const one = await page.touchscreen.touchStart(middle.x - 30, middle.y);
    const two = await page.touchscreen.touchStart(middle.x + 30, middle.y);
    for (let i = 1; i <= 6; i++) {
      await one.move(middle.x - 30 - i * 10, middle.y);
      await two.move(middle.x + 30 + i * 10, middle.y);
    }
    await one.end();
    await two.end();
    await drawn(page);
    const after = await size();
    expect(after.w / before.w).toBeCloseTo(3, 0);
    // Nothing on the board was moved by it.
    expect(await page.$eval('.save-state', (e) => (e as HTMLElement).innerText).catch(() => '')).not.toMatch(/Saving|Saved/);
  });

  it('a long touch opens the menu', async () => {
    const page = await visit('/studio/?template=desk-track', PHONE);
    const board = await boardOf(page, 841);
    const [x, y] = board.at(420, 300);
    const finger = await page.touchscreen.touchStart(x, y);
    await pause(700);
    await finger.end();
    await says(page, '[role=menu]', /^Cut\b[^]*\nCopy\b[^]*\nPaste here\b/);
    // Lifting the finger over the menu chose nothing.
    await pause(200);
    expect(await page.$('[role=menu]')).not.toBeNull();
  });

  it('checks, drive and print can be reached', async () => {
    const page = await visit('/studio/?template=valley-run', PHONE);
    await page.waitForSelector('.board-edge');
    await tap(page, '.chip');
    await says(page, '.panel', /No problems found/);
    await tap(page, '::-p-xpath(//button[@role="tab"][contains(., "Drive")])');
    await tap(page, '.panel .btn-go');
    await says(page, '.verdict', /^Finished in 20\.6 s/);
    await tap(page, by('button', 'All commands'));
    await page.keyboard.type('print');
    await tap(page, '[role=option]');
    await says(page, 'dialog[open]', /page/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
});
