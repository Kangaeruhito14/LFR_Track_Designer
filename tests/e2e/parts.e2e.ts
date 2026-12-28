/** Pieces of track that a person keeps, and uses again in other tracks. */
import type { Page } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import type { PathElement, TrackDocument } from '@/core/document/types';
import { findTemplate } from '@/templates';
import { type Board, FIREFOX, PHONE, by, choose, chooseFile, click, download, drawn, emptyBoard, keys, opened, pick, press, saved, says, visit } from './browser';

const tiles = (page: Page): Promise<string[]> => page.$$eval('.own-parts .tile:not(.tile-tool) > span', (all) => all.map((e) => (e as HTMLElement).innerText));
const shows = async (page: Page, expected: readonly string[]): Promise<void> => {
  await page.waitForFunction((all) => JSON.stringify([...document.querySelectorAll<HTMLElement>('.own-parts .tile:not(.tile-tool) > span')].map((e) => e.innerText)) === all, { timeout: 8000 }, JSON.stringify(expected)).catch(() => undefined);
  expect(await tiles(page)).toEqual(expected);
};
const lines = (doc: TrackDocument): PathElement[] => doc.elements.filter((e) => e.type === 'path');

/** A line with a corner, and a gap in it. All of it is selected at the end. */
async function drawCorner(page: Page, board: Board): Promise<void> {
  await keys(page, 'p');
  await board.click(400, 500);
  await board.click(900, 500);
  await board.click(900, 800);
  await keys(page, 'Enter');
  await pick(page, 'Gap');
  await board.click(600, 500);
  await keys(page, 'Control+a');
}
/** Saves what is selected, from the menu. The name that is suggested is overwritten. */
async function keep(page: Page, name: string): Promise<void> {
  await press(page, 'Edit', 'menuitem');
  await choose(page, 'Save to My parts…');
  await page.waitForSelector('.part-new');
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await says(page, '.toast', new RegExp(`“${name}” is in the library now`));
}

describe('a part of my own', () => {
  it('goes into another track as one piece, with everything on its line, and joins the line that is there', async () => {
    const page = await visit('/studio/');
    await drawCorner(page, await emptyBoard(page));
    await keep(page, 'Corner with a gap');
    await shows(page, ['Corner with a gap']);

    const other = await visit('/studio/', { beside: page });
    const board = await emptyBoard(other);
    await shows(other, ['Corner with a gap']);
    await keys(other, 'p');
    await board.click(300, 1000);
    await board.click(800, 1000);
    await keys(other, 'Enter');
    // The pointer holds the middle of the part. Its first end is about 250 mm left of that and 150 mm above it, so near the end of the line.
    await pick(other, 'Corner with a gap');
    await board.click(1060, 1160);
    await says(other, '.who-many', /^2 things selected$/);
    const doc = await saved(other);
    expect(doc.elements.map((e) => e.type)).toEqual(['path', 'path', 'span']);
    const [line, part] = lines(doc);
    const end = line.shape.nodes.at(-1)!;
    const near = [part.shape.nodes[0], part.shape.nodes.at(-1)!].map((n) => Math.hypot(n.x - end.x, n.y - end.y));
    expect(Math.min(...near)).toBeLessThan(0.001);
    // The gap belongs to the new line, and not to the one in the first track.
    expect(doc.elements[2]).toMatchObject({ type: 'span', at: { pathId: part.id } });
  });

  it('can be turned and mirrored before it is put down, and undone in one step', async () => {
    const page = await visit('/studio/');
    const board = await emptyBoard(page);
    await drawCorner(page, board);
    await keep(page, 'Corner');
    await pick(page, 'Corner');
    await page.mouse.move(...board.at(1700, 600), { steps: 4 });
    await keys(page, 'r');
    await keys(page, 'f');
    await board.click(1700, 600);
    const [first, placed] = lines(await saved(page));
    // Before: to the right, then down. Mirrored and turned: down, then to the right.
    const way = (l: PathElement) => l.shape.nodes.slice(1).map((n, i) => [Math.round(n.x - l.shape.nodes[i].x), Math.round(n.y - l.shape.nodes[i].y)]);
    expect([way(first), way(placed)]).toEqual([[[500, 0], [0, 300]], [[0, 500], [300, 0]]]);
    // It lies on the grid, as the piece did that it was made from.
    expect(placed.shape.nodes.every((n) => Math.abs(n.x / 10 - Math.round(n.x / 10)) < 1e-6 && Math.abs(n.y / 10 - Math.round(n.y / 10)) < 1e-6)).toBe(true);
    await keys(page, 'Control+z');
    expect((await saved(page)).elements).toHaveLength(2);
  });

  it('can be renamed, deleted and put back, and every tab follows', async () => {
    const page = await visit('/studio/');
    await drawCorner(page, await emptyBoard(page));
    await keep(page, 'Corner');
    const other = await visit('/studio/', { beside: page });
    await emptyBoard(other);
    await shows(other, ['Corner']);
    await page.bringToFront();
    await press(page, 'More for Corner');
    await choose(page, 'Rename');
    await page.keyboard.type('A slip of the hand');
    await page.keyboard.press('Escape');
    await shows(page, ['Corner']);
    await press(page, 'More for Corner');
    await choose(page, 'Rename');
    await page.keyboard.type('Sharp corner');
    await page.keyboard.press('Enter');
    await shows(page, ['Sharp corner']);
    await other.bringToFront();
    await shows(other, ['Sharp corner']);
    await page.bringToFront();
    await press(page, 'More for Sharp corner');
    await choose(page, 'Delete');
    await shows(page, []);
    await press(page, 'Put back');
    await shows(page, ['Sharp corner']);
    await page.reload({ waitUntil: 'load' });
    await shows(page, ['Sharp corner']);
  });

  it('needs its line, and the window says so', async () => {
    const page = await visit('/studio/');
    const board = await emptyBoard(page);
    await drawCorner(page, board);
    await keys(page, 'Escape');
    await click(page, by('tab', 'Layers'));
    await click(page, '::-p-xpath(//button[contains(@class, "row-main")][span[text()="Gap"]])');
    await press(page, 'Edit', 'menuitem');
    await choose(page, 'Save to My parts…');
    await says(page, 'dialog[open]', /sits on a line and needs it/);
    await press(page, 'Close', 'button');
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  });
});

it('works without a mouse', async () => {
  const page = await visit('/studio/');
  await drawCorner(page, await emptyBoard(page));
  await keys(page, 'Control+k');
  await page.keyboard.type('save to my parts');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.part-new');
  await page.keyboard.type('Corner');
  await page.keyboard.press('Enter');
  await shows(page, ['Corner']);
  // From the library, a part that is chosen with the keyboard goes to the middle of the view.
  await page.focus('.own-parts .tile');
  await page.keyboard.press('Enter');
  await says(page, '.who-many', /^2 things selected$/);
  expect(lines(await saved(page))).toHaveLength(2);
  // The command search finds it, too.
  await keys(page, 'Control+k');
  await page.keyboard.type('corner my parts');
  await says(page, '[role=option][aria-selected=true]', /Corner/);
});

it.skipIf(FIREFOX)('works on a phone', async () => {
  const page = await visit('/studio/?template=desk-track', PHONE);
  await opened(page);
  await drawn(page);
  await keys(page, 'Control+a');
  await keys(page, 'Control+k');
  await page.keyboard.type('save to my parts');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.part-new');
  await page.keyboard.type('Desk');
  await press(page, 'Save part');
  await press(page, 'Show it');
  await shows(page, ['Desk']);
  await (await page.waitForSelector('.own-parts .tile'))!.tap();
  // The library makes room for the board.
  await page.waitForFunction(() => !document.querySelector('.library'));
  const box = await page.$eval('.canvas', (e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  await page.touchscreen.tap(box.x, box.y);
  await drawn(page);
  expect((await saved(page)).elements).toHaveLength(findTemplate('desk-track')!.build().elements.length * 2);
});

it('is in the backup, also when there is no track, comes back only once, and goes with everything else', async () => {
  const page = await visit('/studio/');
  await drawCorner(page, await emptyBoard(page));
  await keep(page, 'Corner');
  await saved(page);
  await page.goto(new URL('/tracks/', page.url()).href, { waitUntil: 'load' });
  await press(page, 'Move to the bin: Untitled track');
  await says(page, '.nothing', /No tracks yet/);
  const backup = await download(page, () => press(page, 'Download a backup'));
  await says(page, '.toast', /^Backup with 1 part downloaded\.$/);

  const other = await visit('/tracks/');
  await other.waitForSelector('.nothing');
  await chooseFile(other, () => press(other, 'Read a backup'), backup.path);
  await says(other, '.toast', /^1 part added\.$/);
  await chooseFile(other, () => press(other, 'Read a backup'), backup.path);
  await says(other, '.toast', /1 part of .* was here already/);
  const library = async (expected: readonly string[]) => {
    await other.goto(new URL('/studio/', other.url()).href, { waitUntil: 'load' });
    await shows(other, expected);
  };
  await library(['Corner']);
  await other.goto(new URL('/tracks/', other.url()).href, { waitUntil: 'load' });
  await press(other, 'Delete everything…');
  await says(other, 'dialog[open]', /1 part, all versions/);
  await Promise.all([other.waitForNavigation({ waitUntil: 'load' }), other.locator(by('button', 'Delete everything')).click()]);
  await library([]);
});
