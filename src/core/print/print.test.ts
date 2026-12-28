import { describe, expect, it } from 'vitest';
import { add, board, component, line, marker, prop, withElements } from '../../../tests/support/build';
import type { TrackDocument } from '../document/types';
import * as B from '../geometry/bounds';
import { checkTrack } from '../rules/report';
import { buildScene } from '../scene/build';
import { cellName, gridOn } from './grid';
import { DEFAULT_PRINT, type PrintOptions, paperById } from './options';
import { pageToSvg } from './page';
import { planPrint } from './plan';
import { preflight } from './preflight';
import { reportPages } from './report';

const plan = (doc: TrackDocument, options: Partial<PrintOptions> = {}) =>
  planPrint(doc, buildScene(doc, { print: true }), { ...DEFAULT_PRINT, ...options });
const ring = () => withElements(board(2400, 1200), component('c', 'circle', 1200, 600, { radius: 500 }));

describe('pages from ordinary paper', () => {
  it('cover the whole board and overlap by exactly the chosen amount', () => {
    const p = plan(ring(), { layout: 'tiles', skipBlank: false, map: false, orientation: 'portrait' });
    expect(p.pages).toHaveLength(p.rows * p.cols);
    const areas = p.pages.map((x) => x.view!.area);
    expect(areas[0]).toMatchObject({ minX: 0, minY: 0 });
    expect(areas[areas.length - 1]).toMatchObject({ maxX: 2400, maxY: 1200 });
    expect(areas[0].maxX - areas[1].minX).toBeCloseTo(10, 9);
    expect(areas[0].maxY - areas[p.cols].minY).toBeCloseTo(10, 9);
    expect(p.pages.every((x) => x.view!.scale === 1)).toBe(true);
  });

  it('need no extra page when the board just fits', () => {
    // 210 − 2 × 8 = 194 mm of picture on each page, and 184 mm more with every page after the first.
    expect(gridOn(board(194, 100).board, 210, 297, DEFAULT_PRINT)!.cols).toBe(1);
    expect(gridOn(board(194 + 184, 100).board, 210, 297, DEFAULT_PRINT)!.cols).toBe(2);
    expect(gridOn(board(194 + 185, 100).board, 210, 297, DEFAULT_PRINT)!.cols).toBe(3);
  });

  it('leave out pages without ink, also in the middle of a ring', () => {
    const p = plan(ring(), { layout: 'tiles', paperId: 'a4', map: false });
    expect(p.blank).toBeGreaterThan(10);
    const middle = { x: 1200, y: 600 };
    expect(p.pages.some((x) => B.contains(x.view!.area, middle))).toBe(false);
    // Every point of the ring is on some page.
    for (let a = 0; a < 360; a += 3) {
      const q = { x: 1200 + 510 * Math.cos((a * Math.PI) / 180), y: 600 + 510 * Math.sin((a * Math.PI) / 180) };
      expect(p.pages.some((x) => B.contains(x.view!.area, q))).toBe(true);
    }
  });

  it('are named like a chess board', () => {
    const grid = { ...gridOn(board(9000, 9000).board, 210, 297, DEFAULT_PRINT)! };
    expect([cellName(grid, 0, 0), cellName(grid, 1, 11), cellName(grid, 25, 0), cellName(grid, 26, 0)]).toEqual(['A1', 'B12', 'Z1', 'AA1']);
    expect(cellName({ ...grid, rows: 1 }, 0, 3)).toBe('4');
  });

  it('put the alignment crosses of neighbours at the same place of the board', () => {
    const p = plan(ring(), { layout: 'tiles', skipBlank: false, map: false });
    const crossesOf = (i: number) => {
      const { view, marks } = p.pages[i];
      return marks.flatMap((m) => (m.kind === 'shape' && m.stroke?.color === '#9ca3af' ? m.contours : []))
        .map((c) => B.center(B.ofPoints(c.segs.flatMap((s) => (s.kind === 'line' ? [s.a, s.b] : [])))))
        .map((q) => `${Math.round(q.x - view!.x + view!.area.minX)},${Math.round(q.y - view!.y + view!.area.minY)}`);
    };
    const shared = crossesOf(0).filter((c) => crossesOf(1).includes(c));
    expect(new Set(shared).size).toBe(2);
  });

  it('refuse impossible settings and far too many pages', () => {
    expect(plan(ring(), { layout: 'tiles', marginMm: 100 }).problem).toContain('no room');
    const huge = withElements(board(50000, 50000), line('a', [[0, 0], [9, 9]]));
    expect(plan(huge, { layout: 'tiles' }).problem).toContain('pages');
    expect(plan(board(), { layout: 'tiles' }).problem).toContain('nothing to print');
  });
});

describe('strips from a roll', () => {
  it('run in the direction that needs fewer of them', () => {
    const p = plan(ring(), { layout: 'strips', rollMm: 1270, map: false });
    expect(p.pages).toHaveLength(1);
    expect(p.pages[0]).toMatchObject({ widthMm: 2416, heightMm: 1270 });
  });
});

describe('one full-size page', () => {
  it('is exactly as large as the board', () => {
    expect(plan(ring()).pages[0]).toMatchObject({ widthMm: 2400, heightMm: 1200 });
  });

  it('grows by the bleed and the cutting ticks', () => {
    const [page] = plan(ring(), { bleedMm: 10 }).pages;
    expect(page).toMatchObject({ widthMm: 2444, heightMm: 1244 });
    expect(page.trim).toEqual({ area: { minX: 22, minY: 22, maxX: 2422, maxY: 1222 }, bleedMm: 10 });
  });
});

describe('the overview', () => {
  it('fits the board on the page and leaves room for the text', () => {
    for (const paperId of ['a4', 'a1', 'letter']) {
      for (const doc of [ring(), withElements(board(500, 3000), line('a', [[0, 0], [9, 9]]))]) {
        const [page] = plan(doc, { layout: 'overview', paperId }).pages;
        const v = page.view!;
        expect(v.x).toBeGreaterThan(0);
        expect(v.x + B.width(v.area) * v.scale).toBeLessThanOrEqual(page.widthMm);
        expect(v.y + B.height(v.area) * v.scale).toBeLessThan(page.heightMm - 20);
      }
    }
  });
});

describe('the map of the pages', () => {
  it('names every page, and leaves the whole track to be seen', () => {
    const p = plan(ring(), { layout: 'tiles', paperId: 'a4' });
    const [map, ...rest] = p.pages;
    const names = map.marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
    expect(rest.length).toBeGreaterThan(10);
    expect(names).toEqual(expect.arrayContaining(rest.map((page) => page.label)));
    const solid = map.marks.filter((m) => m.kind === 'shape' && m.fill !== undefined && (m.opacity ?? 1) > 0.8);
    expect(solid).toEqual([]);
  });
});

describe('the printed report', () => {
  it('stays inside the paper, on as many pages as it needs', () => {
    let doc = ring();
    doc = add(doc, (d) => marker(d, 's', 'startFinish', 'c/0', 0));
    const report = checkTrack({ ...doc, rules: { profileId: 'robotex-line-2026' } });
    const pages = reportPages({ ...doc, title: 'A very long title '.repeat(10) }, report, paperById('a4'), '27 December 2026');
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      for (const m of page.marks) {
        if (m.kind !== 'text') continue;
        expect(m.y).toBeLessThan(297 - 10);
        expect(m.x).toBeGreaterThanOrEqual(0);
      }
    }
    const said = pages.flatMap((p) => p.marks).flatMap((m) => (m.kind === 'text' ? [m.text] : []));
    expect(said.some((t) => t.includes('not an approval'))).toBe(true);
  });
});

describe('warnings before printing', () => {
  it('mention what will be missing', () => {
    const doc = withElements(board(), line('a', [[100, 100], [900, 100]], false, { layerId: 'notes' }), line('b', [[100, 300], [900, 300]], false, { hidden: true }));
    const said = preflight(doc, DEFAULT_PRINT, plan(doc)).map((n) => n.text).join(' ');
    expect(said).toContain('1 line is hidden');
    expect(said).toContain('1 line lies on a layer that does not print');
  });

  it('mention pages longer than PDF programs agree on', () => {
    const doc = withElements(board(6000, 1000), line('a', [[100, 100], [900, 100]]));
    expect(preflight(doc, DEFAULT_PRINT, plan(doc)).some((n) => n.text.includes('5.08 m'))).toBe(true);
  });
});

it('shows on screen what it prints', () => {
  const doc = add(ring(), (d) => prop(d, 'p', 'ramp', 'c/0', 300));
  const [page] = plan(doc, { layout: 'overview' }).pages;
  const svg = pageToSvg(page, buildScene(doc, { print: true }), { prefix: 'p0' });
  expect(svg).toContain('viewBox="0 0 297 210"');
  expect(svg).toContain('A500 500');
});
