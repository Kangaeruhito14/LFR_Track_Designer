/** Several things at once: finding all of one kind, changing them together, and what stays out of it. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import { writeDocument } from '@/core/document/parse';
import type { ComponentElement, ImageElement, SpanElement, TrackDocument } from '@/core/document/types';
import { add, board as empty, component, gap, line, marker, withElements } from '../support/build';
import { type Board, FIREFOX, PHONE, boardOf, choose, chooseFile, download, emptyBoard, fill, keys, opened, pause, press, saved, says, textOf, visit } from './browser';

/** Two lines with three gaps of different lengths and a locked one, two markers and two zigzags. */
const track = (): TrackDocument => add(
  withElements(
    empty(2400, 1200), line('a', [[200, 200], [2200, 200]]), line('b', [[200, 500], [2200, 500]]),
    component('z', 'zigzag', 200, 900, { teeth: 3 }), component('y', 'zigzag', 1300, 900, { teeth: 5 }),
  ),
  (d) => gap(d, 'g1', 'a', 400, 60), (d) => gap(d, 'g2', 'a', 900, 90), (d) => gap(d, 'g3', 'b', 400, 90),
  (d) => ({ ...gap(d, 'g4', 'b', 1200, 150), locked: true, name: 'Long gap' }),
  (d) => marker(d, 's', 'start', 'a', 1600), (d) => marker(d, 'c', 'checkpoint', 'b', 1600),
);

async function open(doc: TrackDocument, visitor: Parameters<typeof visit>[1] = {}): Promise<{ page: Page; board: Board }> {
  const path = join(mkdtempSync(join(tmpdir(), 'trackforge-')), 'several.trackforge');
  writeFileSync(path, writeDocument(doc));
  const page = await visit('/studio/', visitor);
  await page.waitForSelector('.board-choice');
  await chooseFile(page, () => press(page, 'Open a file'), path);
  await opened(page);
  return { page, board: await boardOf(page, doc.board.widthMm) };
}

const gaps = async (page: Page): Promise<number[]> => (await saved(page)).elements.filter((e): e is SpanElement => e.type === 'span').map((e) => e.lengthMm);
/** What a field shows, or the grey word in it when it is empty. */
const shows = (page: Page, label: string): Promise<string> =>
  page.$$eval('.panel .field', (all, l) => { const input = all.find((f) => f.querySelector('label')?.textContent === l)?.querySelector('input'); return input ? input.value || input.placeholder : 'no such field'; }, label);

describe('all of one kind', () => {
  it('are found from one of them, and changed together in one step', async () => {
    const { page, board } = await open(track());
    await page.mouse.click(...board.at(600, 200), { button: 'right' });
    await choose(page, 'Select all of this kind');
    // The locked one stays out of it.
    await says(page, '.who-many', /^3 things selected$/);
    expect(await shows(page, 'Length')).toBe('Mixed');
    expect(await shows(page, 'From line start')).toBe('no such field');
    await fill(page, 'Length', '12 cm');
    expect(await shows(page, 'Length')).toBe('120 mm');
    expect(await gaps(page)).toEqual([120, 120, 120, 150]);
    await press(page, 'Undo change length');
    expect(await gaps(page)).toEqual([60, 90, 90, 150]);
    await says(page, '.who-many', /^3 things selected$/);
  });

  it('can be picked out of everything that is selected', async () => {
    const { page } = await open(track());
    await keys(page, 'Control+a');
    await says(page, '.who-many', /^9 things selected$/);
    await press(page, 'Zigzag 2');
    await says(page, '.who-many', /^2 things selected$/);
    expect(await shows(page, 'Teeth')).toBe('Mixed');
    await fill(page, 'Teeth', '4');
    await fill(page, 'Line width', '15');
    const zigzags = (await saved(page)).elements.filter((e): e is ComponentElement => e.type === 'component');
    expect(zigzags.map((e) => [e.params.teeth, e.widthMm, e.x])).toEqual([[4, 15, 200], [4, 15, 1300]]);
  });

  it('are found with the keyboard alone', async () => {
    const { page, board } = await open(track());
    await board.click(600, 200);
    await keys(page, 'Control+k');
    await page.keyboard.type('all of this kind');
    await page.keyboard.press('Enter');
    await says(page, '.who-many', /^3 things selected$/);
    // Things on a line slide along it. There is nothing to turn or to mirror about them.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await keys(page, 'r');
    await keys(page, 'Delete');
    const doc = await saved(page);
    expect(doc.elements.map((e) => e.id).sort()).toEqual(['a', 'b', 'c', 'g4', 's', 'y', 'z']);
    // Nothing is left that has more of its kind on the board.
    await board.click(1800, 200);
    await press(page, 'Edit', 'menuitem');
    expect(await page.$$eval('[role=menu] button', (all) => all.filter((b) => /^Select all/.test(b.innerText)).map((b) => [b.innerText.split('\n')[0], b.disabled]))).toEqual([['Select all', false], ['Select all of this kind', true]]);
  });

  // Firefox cannot be told that it is used with a finger.
  it.skipIf(FIREFOX)('are changed on a phone', async () => {
    const { page, board } = await open(track(), PHONE);
    const finger = await page.touchscreen.touchStart(...board.at(600, 200));
    await pause(700);
    await finger.end();
    await choose(page, 'Select all of this kind');
    await press(page, 'Show the panel');
    await says(page, '.who-many', /^3 things selected$/);
    await fill(page, 'Length', '70');
    expect(await gaps(page)).toEqual([70, 70, 70, 150]);
  });
});

it('what is locked keeps its look, also when it is selected with others', async () => {
  const { page, board } = await open(track());
  await board.click(600, 200);
  await press(page, 'Layers', 'tab');
  await page.keyboard.down('Shift');
  await press(page, 'Long gap');
  await page.keyboard.up('Shift');
  await says(page, '.panel .note', /^1 thing is locked and keeps its look and place\.$/);
  expect(await shows(page, 'Length')).toBe('60 mm');
  await fill(page, 'Length', '80');
  expect(await gaps(page)).toEqual([80, 90, 90, 150]);
});

it('a picture can be mirrored, on the board and in what is exported', async () => {
  const page = await visit('/studio/');
  const board = await emptyBoard(page);
  // Black on the left, white on the right.
  const picture = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 200 });
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 400, 200);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 200, 200);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const path = join(mkdtempSync(join(tmpdir(), 'trackforge-')), 'half.png');
  writeFileSync(path, Buffer.from(picture, 'base64'));
  await press(page, 'File', 'menuitem');
  await chooseFile(page, () => choose(page, 'Add logo or picture…'), path);
  await says(page, '.panel', /Mirrored/);

  /** How light the picture is a quarter of its width left and right of its middle, in an image of the whole board. */
  const sides = (png: string): Promise<string[]> => page.evaluate(async (data) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }));
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0);
    return [1020, 1380].map((x) => (ctx.getImageData(Math.round((x / 2400) * image.width), Math.round(image.height / 2), 1, 1).data[0] > 128 ? 'light' : 'dark'));
  }, png);
  const onBoard = async () => {
    const [[x, y], [right, bottom]] = [board.at(0, 0), board.at(2400, 1200)];
    // Otherwise the browser makes the window another size for a moment, and the panels make room.
    return sides(await page.screenshot({ clip: { x, y, width: right - x, height: bottom - y }, encoding: 'base64', captureBeyondViewport: false }));
  };
  expect(await onBoard()).toEqual(['dark', 'light']);
  await keys(page, 'Shift+h');
  expect(await onBoard()).toEqual(['light', 'dark']);
  const { mirrored, rotation } = (await saved(page)).elements[0] as ImageElement;
  expect({ mirrored, rotation }).toEqual({ mirrored: true, rotation: 0 });

  await keys(page, 'Control+e');
  await (await page.waitForSelector('input[name=format][value=png]'))!.click();
  const png = await download(page, () => press(page, 'Download PNG'));
  expect(await sides(png.data.toString('base64'))).toEqual(['light', 'dark']);

  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await press(page, 'Mirrored', 'checkbox');
  expect(await onBoard()).toEqual(['dark', 'light']);
  expect(await textOf(page, '.panel')).not.toContain('Mixed');
});
