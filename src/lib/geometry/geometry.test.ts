/**
 * Geometry kernel tests.
 *
 * These check geometric TRUTH, not that functions return something. A circle of
 * radius 100 must measure 628.3 mm and report a minimum radius of 100 — if the
 * kernel cannot get that right, nothing built on it (validation, statistics,
 * export at true physical size) can be trusted either.
 */
import { describe, expect, it } from 'vitest';

import {
  ACTUAL_SIZE,
  convert,
  drawnToReal,
  formatLength,
  formatScale,
  fromMm,
  parseScale,
  realToDrawn,
  toMm,
} from './units';

import {
  arcTo,
  bounds,
  boundsSize,
  countTurns,
  totalTurning,
  cubicAt,
  cubicTangentAt,
  curvatureAt,
  dist,
  lineTo,
  offsetPolyline,
  path,
  pathLength,
  pointOnCircle,
  polylineLength,
  pt,
  samplePath,
  segmentIntersection,
  selfIntersections,
  summariseCurvature,
  toPathD,
  trackEdges,
} from './path';

import {
  DEG,
  arcCorner,
  concat,
  gap,
  hairpin,
  junction,
  loop,
  sCurve,
  serpentine,
  spiral,
  spiralOuterRadius,
  straight,
  uTurn,
} from './generators';

// ── units ──────────────────────────────────────────────────────────────────

describe('units', () => {
  it('converts between every unit through millimetres', () => {
    expect(toMm(1, 'm')).toBe(1000);
    expect(toMm(1, 'cm')).toBe(10);
    expect(toMm(1, 'inch')).toBeCloseTo(25.4, 10);
    expect(fromMm(1000, 'm')).toBe(1);
    expect(convert(1, 'm', 'cm')).toBe(100);
    expect(convert(12, 'inch', 'mm')).toBeCloseTo(304.8, 10);
  });

  it('round-trips any unit without drift', () => {
    for (const u of ['mm', 'cm', 'm', 'inch'] as const) {
      expect(fromMm(toMm(123.456, u), u)).toBeCloseTo(123.456, 9);
    }
  });

  it('parses and formats drawing scales', () => {
    expect(parseScale('1:10')).toEqual({ numerator: 1, denominator: 10 });
    expect(parseScale(' 2 : 5 ')).toEqual({ numerator: 2, denominator: 5 });
    expect(formatScale({ numerator: 1, denominator: 20 })).toBe('1:20');
    expect(() => parseScale('banana')).toThrow();
    expect(() => parseScale('1:0')).toThrow();
  });

  it('keeps real-world size recoverable at any scale', () => {
    const scale = parseScale('1:10');
    // A 6 m arena drawn at 1:10 occupies 600 mm of paper.
    expect(realToDrawn(6000, scale)).toBe(600);
    expect(drawnToReal(600, scale)).toBe(6000);
    expect(realToDrawn(6000, ACTUAL_SIZE)).toBe(6000);
  });

  it('formats lengths with unit-appropriate precision', () => {
    expect(formatLength(1234.5, 'mm')).toBe('1234.5 mm');
    expect(formatLength(1000, 'm')).toBe('1.000 m');
  });
});

// ── primitives ─────────────────────────────────────────────────────────────

describe('path primitives', () => {
  it('measures a straight polyline exactly', () => {
    expect(polylineLength([pt(0, 0), pt(3, 4)])).toBe(5);
    expect(dist(pt(0, 0), pt(3, 4))).toBe(5);
  });

  it('evaluates a cubic at its endpoints and midpoint', () => {
    const p0 = pt(0, 0);
    const c1 = pt(0, 100);
    const c2 = pt(100, 100);
    const p1 = pt(100, 0);
    expect(cubicAt(p0, c1, c2, p1, 0)).toEqual(p0);
    expect(cubicAt(p0, c1, c2, p1, 1)).toEqual(p1);
    const mid = cubicAt(p0, c1, c2, p1, 0.5);
    expect(mid.x).toBeCloseTo(50, 9);
    expect(mid.y).toBeCloseTo(75, 9); // 3/4 of the control height
  });

  it('gives a tangent that points along the curve', () => {
    const t = cubicTangentAt(pt(0, 0), pt(50, 0), pt(100, 0), pt(150, 0), 0.5);
    expect(t.y).toBeCloseTo(0, 9);
    expect(t.x).toBeGreaterThan(0);
  });

  it('computes bounds and size', () => {
    const b = bounds([pt(-10, 5), pt(30, -2), pt(12, 40)]);
    expect(b).toEqual({ minX: -10, minY: -2, maxX: 30, maxY: 40 });
    expect(boundsSize(b)).toEqual({ width: 40, height: 42 });
  });
});

// ── the number that matters: radius ────────────────────────────────────────

describe('curvature', () => {
  it('reports a straight line as infinite radius', () => {
    const pts = [pt(0, 0), pt(10, 0), pt(20, 0), pt(30, 0)];
    expect(summariseCurvature(pts).minRadiusMm).toBe(Infinity);
  });

  it('recovers the radius of a known circle', () => {
    const r = 100;
    const pts = Array.from({ length: 181 }, (_, i) => pointOnCircle(pt(0, 0), r, (i * 2 * Math.PI) / 180));
    const { minRadiusMm } = summariseCurvature(pts);
    expect(minRadiusMm).toBeCloseTo(r, 1);
  });

  it('finds the tightest radius when a path mixes gentle and tight curves', () => {
    const gentle = samplePath(arcCorner(pt(0, 0), { radiusMm: 400, sweepRad: Math.PI / 2 }), {
      resolutionMm: 1,
    });
    const tight = samplePath(
      arcCorner(gentle[gentle.length - 1], { radiusMm: 60, sweepRad: -Math.PI / 2, headingRad: Math.PI / 2 }),
      { resolutionMm: 1 },
    );
    const { minRadiusMm } = summariseCurvature([...gentle, ...tight]);
    // It must find the 60, not average toward the 400.
    expect(minRadiusMm).toBeGreaterThan(55);
    expect(minRadiusMm).toBeLessThan(70);
  });

  it('signs curvature by turn direction', () => {
    expect(curvatureAt(pt(0, 0), pt(1, 1), pt(2, 0))).toBeLessThan(0); // right
    expect(curvatureAt(pt(0, 0), pt(1, -1), pt(2, 0))).toBeGreaterThan(0); // left
  });

  it('counts real turns, not vertices', () => {
    const straightRun = [pt(0, 0), pt(100, 0), pt(200, 0), pt(300, 0), pt(400, 0)];
    expect(countTurns(straightRun)).toBe(0);

    const s = samplePath(serpentine(pt(0, 0), { bends: 4, pitchMm: 200, amplitudeMm: 120 }), {
      resolutionMm: 4,
    });
    // Four bends alternate direction, so at least three reversals register.
    expect(countTurns(s)).toBeGreaterThanOrEqual(3);
  });

  it('measures total turning, which turn counts alone miss', () => {
    // A closed loop turns through one full revolution however many corners it
    // has, so an oval and a rounded rectangle agree; a spiral does not.
    const circle: ReturnType<typeof pt>[] = [];
    for (let i = 0; i <= 360; i += 2) {
      const a = (i * Math.PI) / 180;
      circle.push(pt(Math.cos(a) * 500, Math.sin(a) * 500));
    }
    expect(totalTurning(circle)).toBeCloseTo(Math.PI * 2, 1);

    const spiralPts = samplePath(
      spiral(pt(0, 0), { turns: 3, innerRadiusMm: 100, spacingMm: 200, resolution: 200 }),
      { resolutionMm: 5 },
    );
    // Three revolutions of winding, where countTurns sees one sustained turn.
    expect(totalTurning(spiralPts)).toBeGreaterThan(Math.PI * 2 * 2.5);
    expect(countTurns(spiralPts)).toBeLessThanOrEqual(2);
  });

  it('reports no turning for a straight line', () => {
    const line = [pt(0, 0), pt(100, 0), pt(200, 0), pt(300, 0)];
    expect(totalTurning(line)).toBeCloseTo(0, 6);
  });
});

// ── generators produce the geometry they claim ─────────────────────────────

describe('generators', () => {
  it('draws a straight of the requested length in the requested direction', () => {
    const p = straight(pt(0, 0), { lengthMm: 250, headingRad: 90 * DEG });
    expect(pathLength(p)).toBeCloseTo(250, 6);
    const end = samplePath(p).at(-1)!;
    expect(end.x).toBeCloseTo(0, 6);
    expect(end.y).toBeCloseTo(250, 6);
  });

  it('gives an arc the arc length its radius and sweep imply', () => {
    const r = 150;
    const sweep = Math.PI / 2;
    const p = arcCorner(pt(0, 0), { radiusMm: r, sweepRad: sweep });
    expect(pathLength(p, { resolutionMm: 0.25 })).toBeCloseTo(r * sweep, 0);
  });

  it('starts an arc tangent to its approach heading', () => {
    // Heading east, turning left: the path must initially continue east.
    const pts = samplePath(arcCorner(pt(0, 0), { radiusMm: 200, sweepRad: Math.PI / 2, headingRad: 0 }), {
      resolutionMm: 0.5,
    });
    const heading = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
    expect(Math.abs(heading)).toBeLessThan(0.02); // still pointing east
  });

  it('makes a U-turn reverse direction and offset by one diameter', () => {
    const r = 100;
    const p = uTurn(pt(0, 0), { radiusMm: r, headingRad: 0, left: true });
    const pts = samplePath(p, { resolutionMm: 0.5 });
    const end = pts.at(-1)!;
    expect(end.x).toBeCloseTo(0, 0);
    expect(end.y).toBeCloseTo(2 * r, 0);
    expect(pathLength(p, { resolutionMm: 0.25 })).toBeCloseTo(Math.PI * r, 0);
  });

  it('returns a hairpin to its approach line', () => {
    const p = hairpin(pt(0, 0), { radiusMm: 80, approachMm: 200, headingRad: 0, left: true });
    const pts = samplePath(p, { resolutionMm: 1 });
    // Out 200, round, back 200 — so it ends near x = 0 again, displaced in y.
    expect(pts.at(-1)!.x).toBeCloseTo(0, 0);
    expect(pts.at(-1)!.y).toBeCloseTo(160, 0);
  });

  it('lands an S-curve at exactly the requested offset, travelling parallel', () => {
    const p = sCurve(pt(0, 0), { lengthMm: 400, offsetMm: 150, headingRad: 0 });
    const pts = samplePath(p, { resolutionMm: 1 });
    const end = pts.at(-1)!;
    expect(end.x).toBeCloseTo(400, 3);
    expect(end.y).toBeCloseTo(150, 3);
    // Departure and arrival headings both along +x.
    const outHeading = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
    const inHeading = Math.atan2(pts.at(-1)!.y - pts.at(-2)!.y, pts.at(-1)!.x - pts.at(-2)!.x);
    expect(Math.abs(outHeading)).toBeLessThan(0.01);
    expect(Math.abs(inHeading)).toBeLessThan(0.01);
  });

  it('grows a spiral by exactly its spacing per turn', () => {
    const params = { turns: 4, innerRadiusMm: 150, spacingMm: 100 };
    const p = spiral(pt(0, 0), params);
    const pts = samplePath(p, { resolutionMm: 2 });
    expect(spiralOuterRadius(params)).toBe(550); // 150 + 4 * 100

    const radii = pts.map((q) => Math.hypot(q.x, q.y));
    expect(Math.min(...radii)).toBeCloseTo(150, 0);
    expect(Math.max(...radii)).toBeCloseTo(550, 0);
    // Monotonic: a spiral never doubles back on its own radius.
    for (let i = 1; i < radii.length; i++) expect(radii[i]).toBeGreaterThanOrEqual(radii[i - 1] - 1e-6);
  });

  it('closes a loop and measures its circumference', () => {
    const r = 250;
    const p = loop(pt(0, 0), { radiusMm: r });
    expect(p.closed).toBe(true);
    expect(pathLength(p, { resolutionMm: 0.25 })).toBeCloseTo(2 * Math.PI * r, 0);
  });

  it('builds junctions with the right number of legs', () => {
    expect(junction(pt(0, 0), { kind: 'T', legMm: 200 })).toHaveLength(2);
    expect(junction(pt(0, 0), { kind: 'X', legMm: 200 })).toHaveLength(2);
    expect(junction(pt(0, 0), { kind: 'Y', legMm: 200 })).toHaveLength(3);
  });

  it('leaves a real hole in a gap section', () => {
    const [before, after] = gap(pt(0, 0), { lengthMm: 300, gapMm: 100, headingRad: 0 });
    expect(pathLength(before)).toBeCloseTo(100, 6);
    expect(pathLength(after)).toBeCloseTo(100, 6);
    // The hole is exactly the gap width.
    const endOfFirst = samplePath(before).at(-1)!;
    expect(after.start.x - endOfFirst.x).toBeCloseTo(100, 6);
  });

  it('concatenates components into one continuous centreline', () => {
    const a = straight(pt(0, 0), { lengthMm: 300, headingRad: 0 });
    const b = arcCorner(pt(300, 0), { radiusMm: 100, sweepRad: Math.PI / 2, headingRad: 0 });
    const joined = concat(a, b);
    expect(pathLength(joined, { resolutionMm: 0.25 })).toBeCloseTo(300 + (Math.PI / 2) * 100, 0);
  });
});

// ── track width: the black line, not the centreline ────────────────────────

describe('track width', () => {
  it('offsets a straight centreline by exactly half the width on each side', () => {
    const centre = [pt(0, 0), pt(100, 0), pt(200, 0)];
    const { left, right } = trackEdges(centre, 20);
    expect(left[1].y).toBeCloseTo(10, 6);
    expect(right[1].y).toBeCloseTo(-10, 6);
    expect(left[1].x).toBeCloseTo(100, 6);
  });

  it('keeps the two edges one width apart around a curve', () => {
    const pts = samplePath(arcCorner(pt(0, 0), { radiusMm: 300, sweepRad: Math.PI / 2 }), {
      resolutionMm: 2,
    });
    const { left, right } = trackEdges(pts, 20);
    for (let i = 1; i < pts.length - 1; i += 5) {
      expect(dist(left[i], right[i])).toBeCloseTo(20, 1);
    }
  });

  it('offsets nothing when the width is zero', () => {
    const centre = [pt(0, 0), pt(50, 50)];
    expect(offsetPolyline(centre, 0)).toEqual(centre);
  });
});

// ── crossings ──────────────────────────────────────────────────────────────

describe('intersections', () => {
  it('finds a crossing point exactly', () => {
    const hit = segmentIntersection(pt(-10, 0), pt(10, 0), pt(0, -10), pt(0, 10));
    expect(hit).not.toBeNull();
    expect(hit!.x).toBeCloseTo(0, 9);
    expect(hit!.y).toBeCloseTo(0, 9);
  });

  it('returns null for parallel and for non-overlapping segments', () => {
    expect(segmentIntersection(pt(0, 0), pt(10, 0), pt(0, 5), pt(10, 5))).toBeNull();
    expect(segmentIntersection(pt(0, 0), pt(1, 0), pt(5, -5), pt(5, 5))).toBeNull();
  });

  it('detects a figure-eight crossing itself, and leaves a simple loop alone', () => {
    const eight = [pt(-100, -100), pt(100, 100), pt(100, -100), pt(-100, 100), pt(-100, -100)];
    expect(selfIntersections(eight).length).toBeGreaterThan(0);

    const square = [pt(0, 0), pt(100, 0), pt(100, 100), pt(0, 100), pt(0, 0)];
    expect(selfIntersections(square)).toHaveLength(0);
  });
});

// ── SVG output stays vector ────────────────────────────────────────────────

describe('SVG emission', () => {
  it('emits real curve commands rather than flattening to a polyline', () => {
    const p = arcTo(path(pt(100, 0)), pt(0, 0), 100, 0, Math.PI / 2);
    const d = toPathD(p);
    expect(d).toMatch(/^M 100 0/);
    expect(d).toContain('A 100 100'); // a genuine arc command
    expect(d).not.toContain('L'); // not chopped into line segments
  });

  it('marks a closed path with Z', () => {
    expect(toPathD(loop(pt(0, 0), { radiusMm: 50 }))).toMatch(/Z$/);
  });

  it('rounds coordinates without losing the shape', () => {
    const p = lineTo(path(pt(0.123456, 0)), pt(10.987654, 0));
    expect(toPathD(p, 2)).toBe('M 0.12 0 L 10.99 0');
  });
});

// ── an end-to-end track, the kind the hero draws ───────────────────────────

describe('a composed circuit', () => {
  const circuit = concat(
    straight(pt(150, 760), { lengthMm: 280, headingRad: 0 }),
    arcCorner(pt(430, 760), { radiusMm: 100, sweepRad: -Math.PI, headingRad: 0 }),
    straight(pt(430, 560), { lengthMm: 130, headingRad: 0 }),
    sCurve(pt(560, 560), { lengthMm: 240, offsetMm: -80, headingRad: 0 }),
  );

  it('is one connected path with a real measured length', () => {
    const len = pathLength(circuit, { resolutionMm: 0.5 });
    expect(len).toBeGreaterThan(900);
    expect(Number.isFinite(len)).toBe(true);
  });

  it('reports a minimum radius no larger than its tightest component', () => {
    const pts = samplePath(circuit, { resolutionMm: 1 });
    const { minRadiusMm } = summariseCurvature(pts);
    expect(minRadiusMm).toBeLessThanOrEqual(105);
  });

  it('fits inside a stated arena', () => {
    const b = bounds(samplePath(circuit, { resolutionMm: 2 }));
    const { width, height } = boundsSize(b);
    expect(width).toBeLessThanOrEqual(1200);
    expect(height).toBeLessThanOrEqual(900);
  });
});
