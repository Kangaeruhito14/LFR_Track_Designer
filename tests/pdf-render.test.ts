/**
 * Draws PDF files with Poppler, a program that has nothing to do with this one, and compares the
 * result with our own picture of the same track. Skipped where Poppler is not installed.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ImageElement, SpanElement, TrackDocument, ZoneElement } from '@/core/document/types';
import { pagesToPdf } from '@/core/export/pdf';
import { rotate, toRad } from '@/core/geometry/vec';
import { DEFAULT_PRINT } from '@/core/print/options';
import { planPrint } from '@/core/print/plan';
import { brightnessOf } from '@/core/raster';
import { buildScene } from '@/core/scene/build';
import { add, board, component, gap, marker, node, path, prop, withElements } from './support/build';

const hasPoppler = (() => {
  try {
    execFileSync('pdftoppm', ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

function everything(): TrackDocument {
  const zone: ZoneElement = {
    id: 'z', type: 'zone', layerId: 'track', fill: 'line', flipsLine: true,
    outline: { closed: true, nodes: [node('a', 1500, 120), node('b', 2000, 120), node('c', 2080, 230), node('d', 2000, 340), node('e', 1500, 340)] },
  };
  const doc = withElements(
    board(2400, 1200),
    path('a', [node('p', 150, 230), node('q', 2250, 230, { radius: 150 }), node('r', 2250, 1000, { radius: 150 }), node('s', 1800, 1000), node('t', 1650, 600), node('u', 1500, 1000)]),
    path('k', [node('p', 1000, 500, { out: { x: 200, y: 0 } }), node('q', 1300, 800, { in: { x: 0, y: -200 } })], false, { cap: 'round' }),
    zone, component('c', 'eight', 700, 800, { radius: 200 }), component('w', 'zigzag', 200, 450),
  );
  return add(doc,
    (d) => marker(d, 's', 'start', 'a', 0), (d) => marker(d, 'm', 'mark', 'c/0', 500, { look: 'ring', offsetMm: 70 }),
    (d) => marker(d, 'x', 'arrow', 'a', 1200, { look: 'arrow', offsetMm: 80 }), (d) => gap(d, 'g', 'a', 900, 80),
    (d): SpanElement => ({ ...gap(d, 'dd', 'a', 2900, 300), kind: 'dash', dash: { onMm: 40, offMm: 20 } }),
    (d): SpanElement => ({ ...gap(d, 'i', 'c/0', 800, 200), kind: 'invert', bandMm: 90 }),
    (d) => prop(d, 'b', 'bridge', 'c/0', 300));
}

describe.skipIf(!hasPoppler)('PDF pages drawn by Poppler', () => {
  let dir = '';
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'trackforge-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** Grey values of one page, at one pixel per millimetre. */
  function draw(bytes: Uint8Array, page: number): { w: number; h: number; at: (x: number, y: number) => number } {
    writeFileSync(join(dir, 'in.pdf'), bytes);
    execFileSync('pdftoppm', ['-gray', '-r', '25.4', '-f', String(page), '-l', String(page), '-singlefile', join(dir, 'in.pdf'), join(dir, 'out')]);
    const raw = readFileSync(join(dir, 'out.pgm'));
    const [, w, h] = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(raw.subarray(0, 40).toString('latin1'))!.map(Number);
    const from = raw.length - w * h;
    return { w, h, at: (x, y) => raw[from + y * w + x] / 255 };
  }

  it('show the full-size track exactly', async () => {
    const doc = everything();
    const scene = buildScene(doc, { print: true });
    const { bytes } = await pagesToPdf(planPrint(doc, scene, DEFAULT_PRINT).pages, scene, { title: 't', date: new Date(0) });
    const theirs = draw(bytes, 1);
    const ours = brightnessOf(scene, 1);
    expect([theirs.w, theirs.h]).toEqual([2400, 1200]);
    let wrong = 0;
    for (let y = 0; y < theirs.h; y++) {
      for (let x = 0; x < theirs.w; x++) {
        const [a, b] = [theirs.at(x, y), ours.data[y * ours.width + x]];
        if ((a < 0.1 && b > 0.9) || (a > 0.9 && b < 0.1)) wrong++;
      }
    }
    expect(wrong).toBe(0);
  });

  it('show where to cut a white mat, with lines that never touch it', async () => {
    const doc = withElements(board(600, 500), component('c', 'circle', 300, 250, { radius: 100 }));
    const scene = buildScene(doc, { print: true });
    const { bytes } = await pagesToPdf(planPrint(doc, scene, { ...DEFAULT_PRINT, cuttingMarks: true }).pages, scene, { title: 't', date: new Date(0) });
    const page = draw(bytes, 1);
    // Poppler rounds a part of a pixel up.
    expect(page.w - 624).toBeLessThanOrEqual(1);
    expect(page.h - 524).toBeLessThanOrEqual(1);
    // A fine line on the border of two pixels can darken either of them.
    const darkest = (x: number, y: number) => Math.min(...[0, -1].flatMap((i) => [0, -1].map((j) => page.at(x + i, y + j))));
    for (const [x, outX] of [[12, -1], [612, 1]]) {
      for (const [y, outY] of [[12, -1], [512, 1]]) {
        const corner = `corner at ${x}, ${y}`;
        expect(darkest(x + outX * 6, y), corner).toBeLessThan(0.95);
        expect(darkest(x, y + outY * 6), corner).toBeLessThan(0.95);
        for (let i = 2; i < 40; i++) expect([darkest(x - outX * i, y), darkest(x, y - outY * i)], corner).toEqual([1, 1]);
      }
    }
  });

  it('show a picture the right way round, turned and mirrored', async () => {
    // Four pixels, of which only the one at the top left is black.
    const pixels = { widthPx: 2, heightPx: 2, rgb: new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255]) };
    const assets = { a: { id: 'a', name: 'a', mime: 'image/png' as const, data: 'AAAA', widthPx: 2, heightPx: 2 } };
    for (const mirrored of [undefined, true]) {
      for (const rotation of [0, 90, 200]) {
        const picture: ImageElement = { id: 'i', type: 'image', layerId: 'track', assetId: 'a', x: 300, y: 250, widthMm: 200, heightMm: 120, rotation, mirrored, opacity: 1 };
        const doc = { ...withElements(board(600, 500), picture), assets };
        const scene = buildScene(doc, { print: true });
        const { bytes, skipped } = await pagesToPdf(planPrint(doc, scene, DEFAULT_PRINT).pages, scene, { title: 't', date: new Date(0), assets, helpers: { decodeImage: async () => pixels } });
        expect(skipped).toBe(0);
        const page = draw(bytes, 1);
        const dark = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
          const p = rotate({ x: i * 60, y: j * 40 }, toRad(rotation));
          return page.at(Math.round(300 + p.x), Math.round(250 + p.y)) < 0.5;
        });
        expect(dark, `${rotation}° ${mirrored ? 'mirrored' : ''}`).toEqual(mirrored ? [false, true, false, false] : [true, false, false, false]);
      }
    }
  });

  it('show the right part of the track on every sheet of paper', async () => {
    const doc = everything();
    const scene = buildScene(doc, { print: true });
    const plan = planPrint(doc, scene, { ...DEFAULT_PRINT, layout: 'tiles', paperId: 'a3', marks: false, map: false });
    const { bytes } = await pagesToPdf(plan.pages, scene, { title: 't', date: new Date(0) });
    const ours = brightnessOf(scene, 1);
    for (const i of [0, 5, plan.pages.length - 1]) {
      const { view } = plan.pages[i];
      const theirs = draw(bytes, i + 1);
      let wrong = 0;
      for (let y = 10; y < theirs.h - 10; y += 3) {
        for (let x = 10; x < theirs.w - 10; x += 3) {
          const [bx, by] = [x + 0.5 - view!.x + view!.area.minX, y + 0.5 - view!.y + view!.area.minY];
          if (bx > view!.area.maxX || by > view!.area.maxY) continue;
          const [a, b] = [theirs.at(x, y), ours.at(bx, by)];
          if ((a < 0.1 && b > 0.9) || (a > 0.9 && b < 0.1)) wrong++;
        }
      }
      expect(wrong, `page ${plan.pages[i].label}`).toBe(0);
    }
  });
});
