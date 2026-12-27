import { describe, expect, it } from 'vitest';
import { parseDocument, writeDocument } from '@/core/document/parse';
import { findPath, trackPaths } from '@/core/document/paths';
import { pointAtS } from '@/core/geometry/path';
import { checkTrack } from '@/core/rules/report';
import { findRoute } from '@/core/topology/route';
import { type FigureName, type Lane, type PageTrack, pageTrack } from './track';

/** The lanes of a page as wide as a laptop: figures left and right, text beside them. */
const DESKTOP: Lane[] = [
  { figure: 'opening', x: 1200, y: 200, w: 940, h: 1000 }, { figure: 'under', x: 180, y: 1400, w: 1940, h: 1200 },
  { figure: 'bends', x: 180, y: 2900, w: 860, h: 900 }, { figure: 'pass', x: 1980, y: 4100, w: 140, h: 300 },
  { figure: 'under', x: 180, y: 4480, w: 1940, h: 900 }, { figure: 'gap', x: 1060, y: 5700, w: 160, h: 900 },
  { figure: 'loop', x: 1300, y: 6900, w: 820, h: 900 }, { figure: 'sheet', x: 180, y: 8100, w: 860, h: 1000 },
  { figure: 'rows', x: 1300, y: 9500, w: 820, h: 800 }, { figure: 'under', x: 180, y: 10700, w: 1940, h: 1300 },
  { figure: 'finish', x: 1500, y: 12300, w: 500, h: 500 },
];
const PAGE = { w: 2300, h: 13200 };
const build = (lanes: Lane[], page = PAGE, bands: Parameters<typeof pageTrack>[2] = []): PageTrack => {
  const track = pageTrack(page, lanes, bands);
  if (!track) throw new Error('No track came out.');
  return track;
};
const shapeOf = (track: PageTrack) => findPath(track.doc, track.line)!;

describe('the track on the home page', () => {
  it('is one line from the start box to the finish box', () => {
    const track = build(DESKTOP);
    expect(trackPaths(track.doc)).toHaveLength(1);
    const route = findRoute(track.doc);
    expect(route.status).toBe('reached');
    expect(route.lengthMm).toBeCloseTo(shapeOf(track).path.length, 0);
  });

  it('can be opened in the studio', () => {
    const result = parseDocument(JSON.parse(writeDocument(build(DESKTOP).doc)));
    expect(result.ok && result.warnings).toEqual([]);
  });

  it('has no error in the drawing', () => {
    const { drawing } = checkTrack(build(DESKTOP).doc);
    expect(drawing.filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('runs through every lane, whatever their order in the list', () => {
    const { path } = shapeOf(build([...DESKTOP].reverse()));
    const points = Array.from({ length: 4000 }, (_, i) => pointAtS(path, (path.length * i) / 3999).point);
    for (const l of DESKTOP) {
      expect(points.some((p) => p.x >= l.x && p.x <= l.x + l.w && p.y >= l.y && p.y <= l.y + l.h), l.figure).toBe(true);
    }
  });

  it('stays inside its lanes, and crosses the page only between them', () => {
    const { path, widthMm } = shapeOf(build(DESKTOP));
    for (let s = 0; s <= path.length; s += 5) {
      const { point: p } = pointAtS(path, s);
      const lane = DESKTOP.find((l) => p.y > l.y + 1 && p.y < l.y + l.h - 1);
      if (!lane) continue;
      expect(p.x, `${lane.figure} at ${Math.round(p.y)}`).toBeGreaterThanOrEqual(lane.x + widthMm / 2);
      expect(p.x, `${lane.figure} at ${Math.round(p.y)}`).toBeLessThanOrEqual(lane.x + lane.w - widthMm / 2);
    }
  });

  it('gives every bend the radius that is written next to it', () => {
    const track = build(DESKTOP);
    const radii = new Set(shapeOf(track).path.corners.map((c) => Math.round(c.radius)));
    const written = track.notes.flatMap((n) => (n.kind === 'radius' ? [n.radius] : []));
    expect(written).toEqual([150, 100, 75, 50]);
    for (const r of written) expect(radii).toContain(r);
  });

  it('crosses itself exactly where the page says so, at a right angle', () => {
    const track = build(DESKTOP);
    const [crossing] = track.notes.flatMap((n) => (n.kind === 'crossing' ? [n.at] : []));
    const { path } = shapeOf(track);
    const passes: number[] = [];
    for (let s = 0; s < path.length; s += 1) {
      const { point, tangent } = pointAtS(path, s);
      if (Math.hypot(point.x - crossing.x, point.y - crossing.y) < 0.8) passes.push(Math.abs(tangent.x));
    }
    expect(Math.min(...passes)).toBeCloseTo(0, 3);
    expect(Math.max(...passes)).toBeCloseTo(1, 3);
  });

  it('turns light where the page is dark', () => {
    const band = { x: 0, y: 9300, w: 2300, h: 1200 };
    const track = build(DESKTOP, PAGE, [band]);
    expect(track.doc.elements.filter((e) => e.type === 'zone')).toHaveLength(1);
    // It enters and leaves the band straight, never along its edge.
    const { path } = shapeOf(track);
    for (let s = 0; s < path.length; s += 1) {
      const { point: p, tangent } = pointAtS(path, s);
      if ([band.y, band.y + band.h].some((y) => Math.abs(p.y - y) < 12)) expect(Math.abs(tangent.x)).toBeLessThan(0.01);
    }
  });

  it('is drawn for any size of lane, down to a few pixels', () => {
    const names: FigureName[] = ['opening', 'under', 'pass', 'gap', 'bends', 'loop', 'sheet', 'rows', 'finish'];
    for (const [w, h] of [[840, 700], [300, 300], [90, 400], [600, 60], [12, 12]]) {
      let y = 40;
      const lanes = names.map((figure): Lane => {
        const lane = { figure, x: 30, y, w, h };
        y += h + 40;
        return lane;
      });
      const { doc, line } = build(lanes, { w: w + 60, h: y + 40 });
      const { path } = findPath(doc, line)!;
      expect(path.length).toBeGreaterThan(0);
      expect(Number.isFinite(path.length)).toBe(true);
      for (const n of findPath(doc, line)!.shape.nodes) expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true);
    }
  });

  it('needs at least one lane', () => {
    expect(pageTrack(PAGE, [])).toBeNull();
    expect(pageTrack(PAGE, [{ figure: 'pass', x: 0, y: 0, w: 0, h: 0 }])).toBeNull();
    expect(pageTrack({ w: 0, h: 0 }, DESKTOP)).toBeNull();
  });
});
