import { describe, expect, it } from 'vitest';
import { add, board, component, line, marker, node, path, withElements } from '../../../tests/support/build';
import { anchorAt, findPath } from '../document/paths';
import { brightnessOf } from '../raster';
import { ROBOT_PRESETS } from '../robot/profile';
import { buildScene } from '../scene/build';
import { findBends } from './bends';
import { closeApproaches, edgeGaps } from './clearance';
import { cornerRadius, courseOf, estimateSpeed } from './course';
import { straightRun } from './straight';

describe('clearance between lines', () => {
  it('measures two parallel lines', () => {
    const doc = withElements(board(), line('a', [[100, 100], [900, 100]]), line('b', [[100, 180], [900, 180]]));
    const [first, ...rest] = closeApproaches(doc, 200);
    expect(rest).toHaveLength(0);
    expect(first.centreMm).toBeCloseTo(80, 3);
    expect(first.spaceMm).toBeCloseTo(60, 3);
  });

  it('measures the legs of a hairpin against each other', () => {
    const doc = withElements(board(), component('h', 'uturn', 500, 500, { radius: 45, lead: 300 }));
    const found = closeApproaches(doc, 150);
    expect(found).toHaveLength(1);
    expect(found[0].centreMm).toBeCloseTo(90, 2);
  });

  it('measures every pair of rows in a serpentine', () => {
    const doc = withElements(board(4000, 3000), component('s', 'serpentine', 500, 500, { rows: 5, length: 900, spacing: 120 }));
    const found = closeApproaches(doc, 150);
    expect(found.length).toBeGreaterThanOrEqual(4);
    for (const f of found) expect(f.centreMm).toBeCloseTo(120, 1);
  });

  it('measures the rings of a spiral, which are one long neighbour and not many', () => {
    const doc = withElements(board(4000, 3000), component('s', 'spiral', 2000, 1500, { halves: 5, spacing: 110, lead: 0 }));
    const found = closeApproaches(doc, 140);
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThan(5);
    expect(found[0].centreMm).toBeCloseTo(110, 1);
  });

  it('finds a slightly tilted neighbour at its closest point', () => {
    const doc = withElements(board(), line('a', [[100, 100], [900, 100]]), line('b', [[100, 200], [900, 150]]));
    expect(closeApproaches(doc, 300)[0].centreMm).toBeCloseTo(50, 0);
  });

  it('ignores corners, crossings, junctions and plain bends', () => {
    for (const kind of ['bend', 'cross', 'tee', 'fork', 'zigzag', 'battlement', 'wave', 'eight']) {
      const doc = withElements(board(4000, 3000), component('c', kind, 1500, 1500));
      expect(closeApproaches(doc, 80), kind).toHaveLength(0);
    }
  });
});

describe('distance to the edge', () => {
  it('uses the true extent of a curve, not its points', () => {
    const doc = withElements(board(1000, 1000), component('c', 'circle', 300, 500, { radius: 250 }));
    expect(edgeGaps(doc)[0]).toMatchObject({ centreMm: expect.closeTo(50, 9), spaceMm: expect.closeTo(40, 9) });
  });

  it('goes negative outside the board', () => {
    const doc = withElements(board(1000, 1000), line('a', [[500, 500], [1200, 500]]));
    expect(edgeGaps(doc)[0].centreMm).toBeCloseTo(-200, 9);
  });

  it('counts the tip of a sharp corner, and a flat end only as far as it goes', () => {
    // A right angle pointing up: its tip is 10 mm × √2 above the corner.
    const roof: [number, number][] = [[200, 400], [400, 200], [600, 400]];
    const space = (doc: ReturnType<typeof board>) => edgeGaps(doc)[0].spaceMm;
    expect(space(withElements(board(1000, 1000), line('a', roof)))).toBeCloseTo(200 - 10 * Math.SQRT2, 9);
    expect(space(withElements(board(1000, 1000), line('a', roof, false, { join: 'round' })))).toBeCloseTo(190, 9);
    const post: [number, number][] = [[500, 500], [500, 150]];
    expect(space(withElements(board(1000, 1000), line('a', post)))).toBeCloseTo(150, 9);
    expect(space(withElements(board(1000, 1000), line('a', post, false, { cap: 'square' })))).toBeCloseTo(140, 9);
    expect(space(withElements(board(1000, 1000), line('a', post, false, { cap: 'round' })))).toBeCloseTo(140, 9);
  });

  it('counts a wide stretch', () => {
    const doc = withElements(board(1000, 1000), line('a', [[200, 100], [800, 100]]));
    const wide = add(doc, (d) => ({ id: 'w', type: 'span', layerId: 'markings', kind: 'width', at: anchorAt(findPath(d, 'a')!, 300), lengthMm: 100, widthMm: 60 }));
    expect(edgeGaps(wide)[0]).toMatchObject({ centreMm: expect.closeTo(100, 9), spaceMm: expect.closeTo(70, 9) });
  });

  it('agrees with the printed picture for bends, corners and free curves', () => {
    const doc = withElements(board(1000, 1000), path('p', [
      node('a', 150, 700), node('b', 330, 90, { radius: 40 }), node('c', 470, 330), node('d', 560, 70),
      node('e', 700, 420, { bulge: -0.8 }), node('f', 820, 160, { out: { x: 60, y: -260 } }), node('g', 900, 600, { in: { x: 40, y: -300 } }),
    ]));
    const map = brightnessOf(buildScene(doc), 4);
    const inkIn = (y: number) => { for (let x = 0; x <= 1000; x += 0.25) if (map.at(x, y) < 0.5) return true; return false; };
    let top = 0;
    while (!inkIn(top)) top += 0.25;
    expect(Math.abs(edgeGaps(doc)[0].spaceMm - top)).toBeLessThan(0.5);
  });
});

describe('bends', () => {
  it('lists arcs, rounded corners, sharp corners and free curves with their radius', () => {
    const doc = withElements(board(), path('p', [
      node('a', 0, 0), node('b', 300, 0, { radius: 60 }), node('c', 300, 300), node('d', 600, 300, { bulge: 1 }),
      node('e', 600, 700, { out: { x: 150, y: 0 } }), node('f', 900, 900, { in: { x: 0, y: -100 } }),
    ]));
    const bends = findBends(doc);
    const radius = (kind: string) => bends.filter((b) => b.kind === kind).map((b) => Math.round(b.radiusMm));
    expect(radius('arc')).toEqual([60, 200]);
    expect(bends.filter((b) => b.kind === 'corner').length).toBeGreaterThanOrEqual(1);
    expect(radius('curve')).toHaveLength(1);
  });

  it('counts a bend once, also when a closed line begins in the middle of it', () => {
    const square = [[200, 200], [800, 200], [800, 800], [200, 800]].map(([x, y], i) => node(`n${i}`, x, y, { radius: 100 }));
    const bends = findBends(withElements(board(), path('lap', square, true)));
    expect(bends).toHaveLength(4);
    for (const b of bends) {
      expect(b.turnDeg).toBeCloseTo(90, 6);
      // The middle of the bend, on the diagonal of the corner.
      expect(Math.hypot(b.point.x - 500, b.point.y - 500)).toBeCloseTo(Math.hypot(200, 200) + 100, 6);
    }
  });

  it('counts a circle as one bend', () => {
    const [only, ...rest] = findBends(withElements(board(), component('c', 'circle', 500, 500, { radius: 200 })));
    expect(rest).toHaveLength(0);
    expect(Math.abs(only.turnDeg)).toBeCloseTo(360, 6);
  });
});

describe('straight runs', () => {
  it('stops at a bend and at a corner', () => {
    const doc = withElements(board(), path('p', [node('a', 0, 0), node('b', 500, 0, { radius: 100 }), node('c', 500, 400), node('d', 900, 400)]));
    const p = findPath(doc, 'p')!;
    expect(straightRun(doc, p, 100, true)).toBeCloseTo(300, 6);
    expect(straightRun(doc, p, 100, false)).toBeCloseTo(100, 6);
  });

  it('goes on across the start of a lap and across a joint between two lines', () => {
    const lap = withElements(board(), component('o', 'oval', 1000, 1000, { length: 1200, width: 600 }));
    const o = findPath(lap, 'o/0')!;
    expect(straightRun(lap, o, 100, true) + straightRun(lap, o, 100, false)).toBeCloseTo(600, 6);
    const two = withElements(board(), line('a', [[0, 0], [300, 0]]), line('b', [[800, 0], [300, 0]]));
    expect(straightRun(two, findPath(two, 'a')!, 100, true)).toBeCloseTo(700, 6);
  });

  it('has a different answer to each side of a corner', () => {
    const doc = withElements(board(), line('a', [[0, 0], [300, 0], [300, 500]]));
    const p = findPath(doc, 'a')!;
    expect(straightRun(doc, p, 300, true)).toBeCloseTo(500, 6);
    expect(straightRun(doc, p, 300, false)).toBeCloseTo(300, 6);
    expect(straightRun(doc, p, 0, false)).toBe(0);
  });

  it('finds nothing straight on a circle', () => {
    const round = withElements(board(), component('c', 'circle', 500, 500));
    expect(straightRun(round, findPath(round, 'c/0')!, 0, true)).toBe(0);
  });

  it('is not interrupted by a line that crosses', () => {
    const doc = withElements(board(), component('c', 'cross', 100, 500, { length: 800 }));
    expect(straightRun(doc, findPath(doc, 'c/0')!, 0, true)).toBeCloseTo(800, 6);
  });
});

describe('speed estimate', () => {
  const [, robot] = ROBOT_PRESETS;
  const run = (kind: string, params = {}) => {
    let doc = withElements(board(6000, 4000), component('c', kind, 1000, 1000, params));
    doc = add(doc, (d) => marker(d, 's', 'start', 'c/0', 0), (d) => marker(d, 'f', 'finish', 'c/0', findPath(d, 'c/0')!.path.length));
    return estimateSpeed(doc, robot)!;
  };

  it('matches the textbook on a straight', () => {
    // Speeding up at 4 m/s² to 1.5 m/s takes 0.375 s and 281 mm. The rest is at top speed.
    const e = run('straight', { length: 2000 });
    expect(e.topSpeed).toBeCloseTo(1.5, 6);
    expect(e.seconds).toBeCloseTo(0.375 + (2 - 0.28125) / 1.5, 2);
  });

  it('never corners faster than the grip allows', () => {
    const e = run('uturn', { radius: 100, lead: 1000 });
    const inBend = e.course.map((c, i) => (c.curvature !== 0 ? e.speeds[i] : 0));
    expect(Math.max(...inBend)).toBeLessThanOrEqual(Math.sqrt(robot.grip * 0.1) + 1e-9);
  });

  it('brakes before a bend instead of stopping dead', () => {
    const e = run('uturn', { radius: 60, lead: 1000 });
    for (let i = 1; i < e.speeds.length; i++) {
      const ds = (e.course[i].s - e.course[i - 1].s) / 1000;
      expect(Math.abs(e.speeds[i] ** 2 - e.speeds[i - 1] ** 2)).toBeLessThanOrEqual(2 * robot.acceleration * ds + 1e-9);
    }
  });

  it('takes a right angle around one wheel, and gentler corners wider', () => {
    expect(cornerRadius(robot, Math.PI / 2)).toBeCloseTo(robot.wheelGapMm / 2, 9);
    expect(cornerRadius(robot, 0.2)).toBeGreaterThan(robot.wheelGapMm);
    expect(cornerRadius(robot, 3)).toBeLessThan(10);
  });

  it('rates a harder track as slower', () => {
    expect(run('zigzag').averageSpeed).toBeLessThan(run('wave').averageSpeed);
    expect(run('wave').averageSpeed).toBeLessThan(run('straight', { length: 2000 }).averageSpeed);
  });

  it('includes every sharp corner of the route in the course', () => {
    let doc = withElements(board(), component('z', 'zigzag', 200, 800));
    doc = add(doc, (d) => marker(d, 's', 'start', 'z/0', 0), (d) => marker(d, 'f', 'finish', 'z/0', 9999));
    expect(courseOf(doc).filter((c) => c.corner !== undefined)).toHaveLength(findBends(doc).length);
  });
});
