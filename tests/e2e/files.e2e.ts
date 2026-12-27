/** Everything that leaves the studio, and comes back in: exports, prints, track files, drawings and links. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page, Permission } from 'puppeteer-core';
import { describe, expect, it } from 'vitest';
import { factsOf } from '@/core/analysis/facts';
import { parseDocument } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';
import { exportDxfOutlines } from '@/core/export/dxf';
import { exportSvg } from '@/core/export/svg';
import { DEFAULT_PRINT } from '@/core/print/options';
import { planPrint } from '@/core/print/plan';
import { buildScene } from '@/core/scene/build';
import { findTemplate } from '@/templates';
import { by, choose, chooseFile, download, expectProblems, keys, press, saved, says, site, visit } from './browser';

const valley = findTemplate('valley-run')!.build();
const open = async (path = '/studio/?template=valley-run'): Promise<Page> => {
  const page = await visit(path);
  await page.waitForSelector('.board-edge');
  return page;
};
/** What is drawn, without the names and dates that every new track gets for itself. */
const drawing = (doc: TrackDocument) => ({ board: doc.board, line: doc.line, elements: doc.elements.length, facts: factsOf(doc) });

/** The size of every page of a PDF, in millimetres. */
const pageSizes = (pdf: Buffer): number[][] =>
  [...pdf.toString('latin1').matchAll(/\/Type \/Page\b.*?\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/gs)].map((m) => [m[1], m[2]].map((v) => Math.round((Number(v) * 25.4) / 72)));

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

  it('drawings from other programs come in at the size that was chosen', async () => {
    const page = await open('/studio/?template=desk-track');
    const folder = mkdtempSync(join(tmpdir(), 'trackforge-'));
    const drawn = join(folder, 'loop.svg');
    writeFileSync(drawn, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400"><script>alert(1)</script><path d="M100 100H700V300H100Z" fill="none" stroke="#000" stroke-width="20"/></svg>');
    await chooseFile(page, () => keys(page, 'Control+o'), drawn);
    await says(page, 'dialog[open]', /How large is this drawing/);
    await (await page.waitForSelector('::-p-xpath(//label[contains(., "1 unit is 1 mm")])'))!.click();
    await press(page, 'Import at 800 mm × 400 mm');
    const doc = await saved(page);
    expect([doc.board.widthMm, doc.board.heightMm, factsOf(doc).inkMm].map(Math.round)).toEqual([800, 400, 1600]);
  });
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
    await other.waitForSelector('.board-edge');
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
  it('puts it on the clipboard', async () => {
    const page = await share(['clipboard-read', 'clipboard-sanitized-write']);
    await says(page, 'dialog[open]', /Copied/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('/studio/#track=');
  });

  it('selects it when the browser does not allow copying, and says so', async () => {
    const page = await share([]);
    await says(page, '.toast', /did not allow copying/);
    expect(await page.evaluate(() => getSelection()?.toString())).toContain('/studio/#track=');
  });
});
