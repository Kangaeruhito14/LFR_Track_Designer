/** Drawing a track with the mouse and with numbers. What counts is what the browser has saved afterwards. */
import type { Page } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import { resolveAnchor } from '@/core/document/paths';
import type { PathElement, TrackDocument, TrackElement } from '@/core/document/types';
import { freeEnds } from '@/core/editing/ends';
import { FIREFOX, boardOf, by, choose, emptyBoard, fill, keys, pick, press, saved, says, site, textOf, visit } from './browser';

const all = <T extends TrackElement['type']>(doc: TrackDocument, type: T) => doc.elements.filter((e): e is Extract<TrackElement, { type: T }> => e.type === type);
const points = (e: PathElement) => e.shape.nodes.map((n) => [n.x, n.y]);
const start = async (): Promise<{ page: Page; board: Awaited<ReturnType<typeof emptyBoard>> }> => {
  const page = await visit('/studio/');
  return { page, board: await emptyBoard(page) };
};

describe('the pen', () => {
  it('sets points on the grid, and closes a lap at its first point', async () => {
    const { page, board } = await start();
    await page.keyboard.press('p');
    for (const [x, y] of [[300, 300], [1500, 300], [1500, 900], [300, 900], [300, 300]]) await board.click(x, y);
    const [lap] = all(await saved(page), 'path');
    expect(points(lap)).toEqual([[300, 300], [1500, 300], [1500, 900], [300, 900]]);
    expect(lap.shape.closed).toBe(true);
    // 3.6 m, and four corners rounded with 100 mm.
    await says(page, '.status-facts', /^Line 3\.43 m$/);
  });

  it('takes exact lengths and turns', async () => {
    const { page, board } = await start();
    await page.keyboard.press('p');
    await board.click(300, 300);
    await board.click(500, 300);
    const add = async (length: string, turn: string) => {
      await page.locator(by('textbox', 'Length of the next piece in mm')).fill(length);
      await page.locator(by('textbox', 'Turn to the right in degrees')).fill(turn);
      await page.keyboard.press('Enter');
    };
    await add('412.5', '90');
    await add('30 cm', '-90');
    await page.keyboard.press('Enter');
    const [line] = all(await saved(page), 'path');
    expect(points(line).map((p) => p.map((v) => Math.round(v * 1000) / 1000))).toEqual([[300, 300], [500, 300], [500, 712.5], [800, 712.5]]);
  });
});

it('a corner gets an exact radius, and undo and redo go through every step', async () => {
  const { page, board } = await start();
  await page.keyboard.press('p');
  for (const [x, y] of [[300, 300], [1200, 300], [1200, 900]]) await board.click(x, y);
  await page.keyboard.press('Enter');
  await keys(page, 'a');
  await board.click(700, 300);
  await board.click(1200, 300);
  await fill(page, 'Radius', '15 cm');
  await fill(page, 'x', '1300');
  const now = all(await saved(page), 'path')[0].shape.nodes[1];
  expect([now.x, now.y, now.radius]).toEqual([1300, 300, 150]);
  await keys(page, 'Escape');
  for (let i = 0; i < 6; i++) await keys(page, 'Control+z');
  expect((await saved(page)).elements).toEqual([]);
  for (let i = 0; i < 6; i++) await keys(page, 'Control+Shift+z');
  const again = all(await saved(page), 'path')[0].shape.nodes[1];
  expect([again.x, again.y, again.radius]).toEqual([1300, 300, 150]);
});

it('parts from the library snap to each other, and what sits on a line stays on it', async () => {
  const { page, board } = await start();
  await pick(page, 'Straight');
  await board.click(700, 600);
  const [right] = freeEnds(await saved(page)).map((e) => e.point).sort((a, b) => b.x - a.x);
  await pick(page, 'Bend');
  // Close to the open end, but not on it.
  await board.click(right.x + 40, right.y + 14);
  let doc = await saved(page);
  expect(all(doc, 'component').map((c) => c.kind)).toEqual(['straight', 'bend']);
  expect(freeEnds(doc)).toHaveLength(2);
  await pick(page, 'Start');
  await board.click(850, 612);
  const place = (d: TrackDocument) => { const m = all(d, 'marker')[0]; return m.place.on === 'path' ? resolveAnchor(d, m.place.at)!.point : null; };
  doc = await saved(page);
  const before = place(doc)!;
  expect(before.y).toBeCloseTo(600, 6);
  // The straight moves by one grid step with everything on it.
  await board.click(1000, 600);
  await keys(page, 'Shift+ArrowDown');
  const after = place(await saved(page))!;
  expect([after.x - before.x, after.y - before.y].map((v) => Math.round(v * 1000) / 1000)).toEqual([0, 10]);
});

it('areas, texts, measurements and guides', async () => {
  const { page, board } = await start();
  await page.keyboard.press('b');
  await board.drag([1800, 200], [2200, 500]);
  await page.keyboard.press('t');
  await board.click(400, 1000);
  await page.keyboard.type('Finals 2027');
  await page.keyboard.press('Escape');
  await page.keyboard.press('m');
  await board.drag([200, 200], [700, 200]);
  await page.keyboard.press('v');
  const canvas = (await (await page.$('.canvas'))!.boundingBox())!;
  await page.mouse.move(canvas.x + 300, canvas.y + 10);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 300, canvas.y + 300, { steps: 6 });
  await page.mouse.up();
  const doc = await saved(page);
  expect(all(doc, 'zone')[0].outline.nodes.map((n) => [n.x, n.y])).toEqual([[1800, 200], [2200, 200], [2200, 500], [1800, 500]]);
  expect(all(doc, 'text')[0].text).toBe('Finals 2027');
  expect([all(doc, 'dimension')[0].a, all(doc, 'dimension')[0].b]).toMatchObject([{ x: 200, y: 200 }, { x: 700, y: 200 }]);
  expect(doc.guides).toMatchObject([{ axis: 'y' }]);
});

it('copies with the menu, the keys and the mouse', async () => {
  const { page, board } = await start();
  await page.keyboard.press('b');
  await board.drag([300, 300], [500, 400]);
  await page.keyboard.press('v');
  await page.mouse.click(...board.at(400, 350), { button: 'right' });
  await choose(page, 'Duplicate');
  await keys(page, 'Control+a');
  await keys(page, 'Control+c');
  await keys(page, 'Control+v');
  expect((await saved(page)).elements).toHaveLength(4);
  await keys(page, 'Delete');
  expect((await saved(page)).elements).toHaveLength(2);
  await page.keyboard.down('Alt');
  await board.drag([310, 310], [310, 810]);
  await page.keyboard.up('Alt');
  const doc = await saved(page);
  expect(doc.elements).toHaveLength(3);
  expect(all(doc, 'zone').at(-1)!.outline.nodes[0]).toMatchObject({ y: 800 });
});

it.skipIf(FIREFOX)('pastes also when a clipboard manager has kept only the words', async () => {
  const { page, board } = await start();
  await page.browserContext().overridePermissions(site.address, ['clipboard-read', 'clipboard-sanitized-write']);
  await page.keyboard.press('b');
  await board.drag([300, 300], [500, 400]);
  await keys(page, 'Control+a');
  await keys(page, 'Control+c');
  // This is what such a program does: it reads the words, and puts them back without anything else.
  await page.evaluate(async () => navigator.clipboard.writeText(await navigator.clipboard.readText()));
  await keys(page, 'Control+v');
  expect(all(await saved(page), 'zone')).toHaveLength(2);
  await page.evaluate(() => navigator.clipboard.writeText('something else'));
  await keys(page, 'Control+v');
  expect(all(await saved(page), 'zone')).toHaveLength(2);
});

it('stops a track from growing beyond what can be opened again', async () => {
  const page = await visit('/studio/?template=desk-track');
  await page.waitForSelector('.board-edge');
  // A lap of 2.07 m, doubled again and again: 1,060 m are fine, and twice as much is not.
  for (let i = 0; i < 10; i++) {
    await keys(page, 'Control+a');
    await keys(page, 'Control+d');
  }
  await says(page, '.toast', /more than a track can hold.*at most 2,000 m long/);
  const count = (await saved(page)).elements.length;
  expect(count).toBe(1024);
  await page.reload();
  await page.waitForSelector('.board-edge');
  expect((await saved(page)).elements).toHaveLength(count);
  expect(await page.$('.toast')).toBeNull();
});

it('a number changes by dragging its label, as one step', async () => {
  const page = await visit('/studio/?template=desk-track');
  await boardOf(page, 1000);
  const label = (await (await page.waitForSelector('.panel label.scrub'))!.boundingBox())!;
  await page.mouse.move(label.x + 5, label.y + 5);
  await page.mouse.down();
  await page.mouse.move(label.x + 45, label.y + 5, { steps: 10 });
  await page.mouse.up();
  const changed = (await saved(page)).board.widthMm;
  await keys(page, 'Control+z');
  expect(changed - (await saved(page)).board.widthMm).toBe(200);
});

it('zooms at the pointer, and goes back to the whole board', async () => {
  const { page, board } = await start();
  const share = () => textOf(page, '.status-zoom');
  const whole = await share();
  await page.mouse.move(...board.at(700, 200));
  await page.keyboard.down('Control');
  await page.mouse.wheel({ deltaY: -400 });
  await page.keyboard.up('Control');
  await page.waitForFunction((z) => (document.querySelector('.status-zoom') as HTMLElement).innerText !== z, {}, whole);
  await page.mouse.move(...board.at(700, 200), { steps: 2 });
  const [, x, y] = (await textOf(page, '.status-at')).match(/x (\d+) y (\d+)/)!.map(Number);
  expect(Math.abs(x - 700) + Math.abs(y - 200)).toBeLessThan(8);
  await press(page, await share());
  expect(await share()).toBe(whole);
});
