/** Everything that leaves the studio, and comes back in: exports, prints, track files, drawings and links. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page, Permission } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import { factsOf } from '@/core/analysis/facts';
import { parseDocument, writeDocument } from '@/core/document/parse';
import type { ImageElement, TrackDocument } from '@/core/document/types';
import { exportDxfOutlines } from '@/core/export/dxf';
import { exportSvg } from '@/core/export/svg';
import { DEFAULT_PRINT } from '@/core/print/options';
import { planPrint } from '@/core/print/plan';
import { buildScene } from '@/core/scene/build';
import { findTemplate } from '@/templates';
import { FIREFOX, by, choose, chooseFile, click, download, emptyBoard, expectProblems, fill, keys, opened, press, saved, says, site, textOf, visit } from './browser';

const valley = findTemplate('valley-run')!.build();
/** A loop of 600 × 200 units, as drawing programs write it. */
const loop = (attributes = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400"${attributes}><script>alert(1)</script><path d="M100 100H700V300H100Z" fill="none" stroke="#000" stroke-width="20"/></svg>`;
const open = async (path = '/studio/?template=valley-run'): Promise<Page> => {
  const page = await visit(path);
  await opened(page);
  return page;
};
/** What is drawn, without the names and dates that every new track gets for itself. */
const drawing = (doc: TrackDocument) => ({ board: doc.board, line: doc.line, elements: doc.elements.length, facts: factsOf(doc) });

/** The size of every page of a PDF, in millimetres. */
const pageSizes = (pdf: Buffer): number[][] =>
  [...pdf.toString('latin1').matchAll(/\/Type \/Page\b.*?\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/gs)].map((m) => [m[1], m[2]].map((v) => Math.round((Number(v) * 25.4) / 72)));

const CUTTING = '.toggle ::-p-text(Cutting marks)';
const OBJECTS = '.toggle ::-p-text(Marks where objects go)';

describe('exports', () => {
  it('every kind of file, at true size', async () => {
    const page = await open();
    const get = async (format: string, name: string) => {
      await keys(page, 'Control+e');
      await (await page.waitForSelector(`input[name=format][value=${format}]`))!.click();
      return download(page, () => press(page, `Download ${name}`));
    };
    expect(pageSizes((await get('pdf', 'PDF')).data)).toEqual([[2400, 2300]]);
    expect((await get('svg', 'SVG')).data.toString()).toBe(exportSvg(valley));
    expect((await get('dxf', 'DXF')).data.toString()).toBe(exportDxfOutlines(valley));
    const png = (await get('png', 'PNG')).data;
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2400, 2300].map((mm) => Math.round((mm / 25.4) * 150)));
    const rows = (await get('csv', 'Route table')).data.toString().trim().split('\r\n');
    expect(Number(rows.at(-1)!.split(',')[0])).toBeCloseTo(factsOf(valley).routeMm!, 0);
    const file = await get('track', 'Track file');
    expect(file.name).toBe('Valley run.trackforge');
    const parsed = parseDocument(JSON.parse(file.data.toString()));
    expect(parsed.ok && drawing(parsed.doc)).toEqual(drawing(valley));
  });

  it('for a print shop get cutting marks with and without a bleed, and both windows say the true size of the page', async () => {
    const page = await open();
    const pdf = async () => pageSizes((await download(page, () => press(page, 'Download PDF'))).data);
    // The mat is 2400 × 2300 mm, and the marks need 12 mm on every side.
    for (const [window, bleed, size] of [['Control+e', 'Bleed on every side', '.export-options .note'], ['Control+p', 'Bleed', '.print-sum']]) {
      await keys(page, window);
      await says(page, size, /2400 mm × 2300 mm/);
      await click(page, CUTTING);
      await says(page, size, /2424 mm × 2324 mm/);
      expect(await pdf()).toEqual([[2424, 2324]]);
      await keys(page, window);
      await fill(page, bleed, '10');
      // The print window remembers what was chosen, the export window begins anew.
      if (window === 'Control+e') await click(page, CUTTING);
      await says(page, size, /2444 mm × 2344 mm/);
      expect(await pdf()).toEqual([[2444, 2344]]);
    }
  });

  it('of the route need a start, and say so', async () => {
    const page = await visit('/studio/');
    const board = await emptyBoard(page);
    const table = async () => {
      await keys(page, 'Control+e');
      await click(page, 'input[name=format][value=csv]');
      await press(page, 'Download Route table');
    };
    await table();
    await says(page, '.toast', /^The table needs a route\. Draw a line first/);
    await press(page, 'Cancel');
    await page.keyboard.press('p');
    for (const x of [400, 2000]) await board.click(x, 600);
    await page.keyboard.press('Enter');
    await table();
    await says(page, '.toast', /^The table needs a route\. There is no start yet\./);
  });

  it('ask about marks for objects only when there are objects', async () => {
    for (const [template, objects] of [['valley-run', false], ['rescue-line', true]] as const) {
      expect(findTemplate(template)!.build().elements.some((e) => e.type === 'prop')).toBe(objects);
      const page = await open(`/studio/?template=${template}`);
      const asked = async (where: string) => expect(await page.$(OBJECTS) !== null, `${template}, ${where}`).toBe(objects);
      await keys(page, 'Control+p');
      await page.waitForSelector(CUTTING);
      await asked('printing');
      await press(page, 'Cancel');
      await keys(page, 'Control+e');
      for (const format of ['pdf', 'svg', 'png']) {
        await click(page, `input[name=format][value=${format}]`);
        await asked(format);
      }
      if (!objects) continue;
      // The same choice gives the same picture, so a difference can only come from the marks.
      const picture = async (marks: boolean) => {
        await click(page, 'input[name=format][value=png]');
        await (await page.waitForSelector(by('combobox', 'Resolution')))!.select('25.4');
        if (marks) await click(page, OBJECTS);
        const { data } = await download(page, () => press(page, 'Download PNG'));
        await keys(page, 'Control+e');
        return data;
      };
      const plain = await picture(false);
      expect((await picture(false)).equals(plain)).toBe(true);
      expect((await picture(true)).equals(plain)).toBe(false);
    }
  });

  it('of a very large picture show how far they are, and can be stopped, even on a slow computer', async () => {
    const page = await open();
    if (!FIREFOX) await page.emulateCPUThrottling(6);
    await keys(page, 'Control+e');
    await (await page.waitForSelector('input[name=format][value=png]'))!.click();
    await press(page, 'Download PNG');
    await page.waitForFunction(() => document.querySelector<HTMLProgressElement>('dialog progress')!.value > 0);
    // A plain click, as a person would do it. The helper asks the busy page many questions first.
    const stop = await (await page.$(by('button', 'Stop')))!.boundingBox();
    await page.mouse.click(stop!.x + stop!.width / 2, stop!.y + stop!.height / 2);
    // A picture that is finished closes the window.
    await page.waitForSelector(by('button', 'Download PNG'));
    expect(await page.$('dialog progress')).toBeNull();
  });

  it('prints as many pages as the plan has, each as large as the paper', async () => {
    const page = await open('/studio/?template=desk-track');
    await keys(page, 'Control+p');
    await (await page.waitForSelector('input[name=layout][value=tiles]'))!.click();
    const desk = findTemplate('desk-track')!.build();
    const plan = planPrint(desk, buildScene(desk, { print: true }), { ...DEFAULT_PRINT, layout: 'tiles' });
    await says(page, '.print-sum', new RegExp(`^${plan.pages.length} pages of 2`));
    const pdf = await download(page, () => press(page, 'Download PDF'));
    const sizes = pageSizes(pdf.data);
    expect(sizes).toHaveLength(plan.pages.length);
    for (const size of sizes) expect([...size].sort((a, b) => a - b)).toEqual([210, 297]);
  });

  it('speaks of the bar to measure only when there is a page with it', async () => {
    const page = await visit('/studio/');
    const board = await emptyBoard(page, 400, 250);
    await page.keyboard.press('p');
    for (const x of [100, 300]) await board.click(x, 125);
    await page.keyboard.press('Enter');
    await keys(page, 'Control+p');
    await click(page, 'input[name=layout][value=tiles]');
    await says(page, '.print-sum', /^\d+ pages of/);
    await says(page, '.foot-note', /measure the 100 mm bar on the first page/);
    await (await page.waitForSelector(by('combobox', 'Paper')))!.select('a2');
    await says(page, '.print-sum', /^1 page of/);
    await says(page, '.foot-note', /^Print at 100 %/);
    expect(await textOf(page, '.foot-note')).not.toContain('bar');
  });
});

describe('track files', () => {
  it('open again with everything in them', async () => {
    const page = await open();
    await press(page, 'File', 'menuitem');
    const file = await download(page, () => choose(page, 'Download track file'));
    const other = await visit('/studio/');
    await chooseFile(other, () => press(other, 'Open a file'), file.path);
    await other.waitForFunction(() => /Valley run/.test(document.title));
    expect(drawing(await saved(other))).toEqual(drawing(valley));
  });

  it('that are damaged are refused with a reason, and the open track stays', async () => {
    const page = await open('/studio/?template=desk-track');
    const folder = mkdtempSync(join(tmpdir(), 'trackforge-'));
    const broken = join(folder, 'broken.trackforge');
    writeFileSync(broken, '{"format": "trackforge", "elements": [');
    await chooseFile(page, () => keys(page, 'Control+o'), broken);
    await says(page, '.toast', /not|cannot|damaged/i);
    expect(await page.title()).toMatch(/Desk track/);
  });

  it.skipIf(FIREFOX)('arrive even when the browser tidies its memory while the window for choosing is open', async () => {
    const page = await open('/studio/?template=desk-track');
    const path = join(mkdtempSync(join(tmpdir(), 'trackforge-')), 'other.trackforge');
    writeFileSync(path, writeDocument(valley));
    const browser = await page.createCDPSession();
    await browser.send('Page.enable');
    await browser.send('DOM.enable');
    await browser.send('Page.setInterceptFileChooserDialog', { enabled: true });
    const window = new Promise<number>((done) => browser.once('Page.fileChooserOpened', (e) => done(e.backendNodeId!)));
    await keys(page, 'Control+o');
    const field = await window;
    await browser.send('HeapProfiler.collectGarbage');
    await browser.send('DOM.setFileInputFiles', { files: [path], backendNodeId: field });
    await says(page, '.toast', /^Opened “Valley run”\.$/);
    expect(await page.$$('input[type=file]')).toEqual([]);
  });

  it('drawings from other programs come in at the size that was chosen', async () => {
    const page = await open('/studio/?template=desk-track');
    const folder = mkdtempSync(join(tmpdir(), 'trackforge-'));
    const drawn = join(folder, 'loop.svg');
    writeFileSync(drawn, loop());
    await chooseFile(page, () => keys(page, 'Control+o'), drawn);
    await says(page, 'dialog[open]', /How large is this drawing/);
    await click(page, '::-p-xpath(//label[contains(., "1 unit is 1 mm")])');
    await says(page, 'dialog[open] .format.is-on', /^800 mm × 400 mm/);
    await press(page, 'New track');
    const doc = await saved(page);
    expect([doc.board.widthMm, doc.board.heightMm, factsOf(doc).inkMm].map(Math.round)).toEqual([800, 400, 1600]);
  });

  it('drawings from Illustrator are read in its own units, and can join the open track', async () => {
    const page = await open('/studio/?template=desk-track');
    await page.browserContext().overridePermissions(site.address, FIREFOX ? [] : ['clipboard-sanitized-write']);
    await keys(page, 'Control+a');
    await keys(page, 'ArrowRight');
    const before = await saved(page);
    await page.evaluate((text) => navigator.clipboard.writeText(text), loop(' id="Layer_1" data-name="Layer 1"'));
    await keys(page, 'Control+v');
    await says(page, 'dialog[open] .format.is-on', /282\.2 mm × 141\.1 mm\s+1 unit is 1\/72 inch, as in Adobe Illustrator/);
    // A click into the field for the width chooses it, and changes nothing yet.
    await click(page, 'dialog[open] .format .input');
    await says(page, 'dialog[open] .format.is-on', /^I know the width\s+282\.2 mm × 141\.1 mm$/);
    await press(page, 'Add to this track');
    await says(page, '.toast', /^Added in the middle of the board\./);
    const after = await saved(page);
    expect([after.id, after.board, after.elements.length]).toEqual([before.id, before.board, before.elements.length + 1]);
    expect(factsOf(after).inkMm - factsOf(before).inkMm).toBeCloseTo((1600 * 25.4) / 72, 0);
    await keys(page, 'Control+z');
    expect((await saved(page)).elements).toEqual(before.elements);
  });
});

it('a photo gets its true size, is locked and drawn over, and never prints', async () => {
  const page = await visit('/studio/');
  const board = await emptyBoard(page);
  // A line of 800 pixels, 100 pixels away from the edge.
  const photo = await page.evaluate(() => {
    const [canvas, ctx] = ((c) => [c, c.getContext('2d')!] as const)(Object.assign(document.createElement('canvas'), { width: 1000, height: 500 }));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1000, 500);
    ctx.fillStyle = '#000000';
    ctx.fillRect(100, 245, 800, 10);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const path = join(mkdtempSync(join(tmpdir(), 'trackforge-')), 'mat.png');
  writeFileSync(path, Buffer.from(photo, 'base64'));
  await press(page, 'File', 'menuitem');
  await chooseFile(page, () => choose(page, 'Add photo to trace…'), path);
  const picture = async () => (await saved(page)).elements.find((e): e is ImageElement => e.type === 'image')!;
  // It fills the board first, so the line is 1920 mm long.
  expect(await picture()).toMatchObject({ widthMm: 2400, heightMm: 1200, layerId: 'notes' });

  await press(page, 'Set scale from a known length');
  await board.drag([240, 600], [2160, 600]);
  await page.keyboard.type('1600');
  await page.keyboard.press('Enter');
  const sized = await picture();
  expect(sized.widthMm / 2000).toBeCloseTo(1, 2);
  expect(sized.heightMm / 1000).toBeCloseTo(1, 2);

  await press(page, 'Lock while tracing');
  await board.drag([1200, 300], [1500, 500]);
  await keys(page, 'p');
  await board.click(240, 600);
  await board.click(1840, 600);
  await keys(page, 'Enter');
  expect(await picture()).toEqual({ ...sized, locked: true });
  expect(factsOf(await saved(page)).inkMm).toBeCloseTo(1600, 0);

  await keys(page, 'Control+e');
  await (await page.waitForSelector('input[name=format][value=svg]'))!.click();
  const svg = (await download(page, () => press(page, 'Download SVG'))).data.toString();
  expect(svg).toContain('<path');
  expect(svg).not.toContain('<image');
});

describe('links', () => {
  it('carry the whole track, and no server ever sees it', async () => {
    const page = await open();
    await press(page, 'Share');
    await page.waitForFunction(() => /#track=/.test(document.querySelector<HTMLTextAreaElement>('.share-link')?.value ?? ''));
    const link = await page.$eval('.share-link', (e) => (e as HTMLTextAreaElement).value);
    const secret = link.split('#track=')[1];
    expect(secret.length).toBeGreaterThan(500);
    site.asked.length = 0;
    const other = await visit(link.slice(site.address.length));
    await opened(other);
    await other.waitForFunction(() => /Valley run/.test(document.title));
    expect(site.asked.length).toBeGreaterThan(3);
    expect(site.asked.filter((a) => a.includes('track=') || a.includes(secret.slice(0, 40)))).toEqual([]);
    // It is a copy: the first change is saved under a name of its own.
    await keys(other, 'Control+a');
    await keys(other, 'ArrowRight');
    const copy = await saved(other);
    expect(copy.title).toBe('Valley run');
    expect(factsOf(copy).routeMm).toBeCloseTo(factsOf(valley).routeMm!, 6);
  });

  it('that are cut off or made up are refused, and the studio still works', async () => {
    const page = await visit('/studio/#track=rZhNj9s2EIb');
    await says(page, 'body', /link|could not|cannot/i);
    expect(await page.$(by('button', 'Start with this size'))).not.toBeNull();
    expectProblems(page, /./);
  });
});

describe('the button that copies the link', () => {
  const share = async (allowed: Permission[]) => {
    const page = await open('/studio/?template=desk-track');
    await page.browserContext().overridePermissions(site.address, allowed);
    await press(page, 'Share');
    await press(page, 'Copy the link');
    return page;
  };
  it.skipIf(FIREFOX)('puts it on the clipboard', async () => {
    const page = await share(['clipboard-read', 'clipboard-sanitized-write']);
    await says(page, 'dialog[open]', /Copied/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('/studio/#track=');
  });

  it.skipIf(FIREFOX)('selects it when the browser does not allow copying, and says so', async () => {
    const page = await share([]);
    await says(page, '.toast', /did not allow copying/);
    expect(await page.evaluate(() => getSelection()?.toString())).toContain('/studio/#track=');
  });
});
