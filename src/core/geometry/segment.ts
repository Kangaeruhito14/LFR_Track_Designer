/**
 * The three curves a track is made of: straight lines, circular arcs and cubic Béziers.
 *
 * Lines and arcs are exact. Nothing here samples an arc to find its radius or its length.
 * `t` runs from 0 to 1 along a segment. For lines and arcs it is proportional to distance.
 */
import * as B from './bounds';
import { FLATTEN_MM } from './tolerance';
import {
  type Vec, add, addScaled, angleOf, clamp, cross, dist, dot, fromAngle, lerp, left, len, mid, right, scale, sub, unit,
} from './vec';

export interface LineSeg {
  readonly kind: 'line';
  readonly a: Vec;
  readonly b: Vec;
}

export interface ArcSeg {
  readonly kind: 'arc';
  readonly c: Vec;
  readonly r: number;
  /** Angle of the start point as seen from the centre, radians. */
  readonly start: number;
  /** Signed angle covered. Positive turns right (clockwise on screen). */
  readonly sweep: number;
}

export interface CubicSeg {
  readonly kind: 'cubic';
  readonly a: Vec;
  readonly c1: Vec;
  readonly c2: Vec;
  readonly b: Vec;
}

export type Segment = LineSeg | ArcSeg | CubicSeg;

export const line = (a: Vec, b: Vec): LineSeg => ({ kind: 'line', a, b });
export const cubic = (a: Vec, c1: Vec, c2: Vec, b: Vec): CubicSeg => ({ kind: 'cubic', a, c1, c2, b });
export const arc = (c: Vec, r: number, start: number, sweep: number): ArcSeg => ({ kind: 'arc', c, r, start, sweep });

/**
 * The arc from a to b with a given bulge, tan(sweep / 4). This is how DXF stores arcs.
 * 0 is a straight line, 1 is a half circle, positive bends to the right.
 */
export function arcFromBulge(a: Vec, b: Vec, bulge: number): Segment {
  const chord = dist(a, b);
  if (Math.abs(bulge) < 1e-9 || chord < 1e-9) return line(a, b);
  const sweep = 4 * Math.atan(bulge);
  const r = (chord * (1 + bulge * bulge)) / (4 * Math.abs(bulge));
  const toCentre = right(unit(sub(b, a)));
  const c = addScaled(mid(a, b), toCentre, Math.sign(sweep) * r * Math.cos(Math.abs(sweep) / 2));
  return arc(c, r, angleOf(sub(a, c)), sweep);
}

export const bulgeOf = (seg: ArcSeg): number => Math.tan(seg.sweep / 4);

/** The arc that leaves a in direction `heading` and passes through b, or a line if b is dead ahead. */
export function arcFromTangent(a: Vec, heading: Vec, b: Vec): Segment {
  const chord = sub(b, a);
  if (len(chord) < 1e-9) return line(a, b);
  // The angle between the tangent and the chord is half the sweep.
  const half = Math.atan2(cross(heading, chord), dot(heading, chord));
  return arcFromBulge(a, b, Math.tan(half / 2));
}

/** The arc through three points, in that order, or null when they lie on one line. */
export function arcThrough(a: Vec, via: Vec, b: Vec): ArcSeg | null {
  const ab = sub(via, a);
  const ac = sub(b, a);
  const d = 2 * cross(ab, ac);
  if (Math.abs(d) < 1e-9) return null;
  const ab2 = dot(ab, ab);
  const ac2 = dot(ac, ac);
  const c = { x: a.x + (ac.y * ab2 - ab.y * ac2) / d, y: a.y + (ab.x * ac2 - ac.x * ab2) / d };
  const start = angleOf(sub(a, c));
  const full = Math.PI * 2;
  const positive = (x: number) => ((x % full) + full) % full;
  const toVia = positive(angleOf(sub(via, c)) - start);
  const toEnd = positive(angleOf(sub(b, c)) - start);
  return arc(c, dist(a, c), start, toVia <= toEnd ? toEnd : toEnd - full);
}

export function segStart(seg: Segment): Vec {
  return seg.kind === 'arc' ? add(seg.c, fromAngle(seg.start, seg.r)) : seg.a;
}

export function segEnd(seg: Segment): Vec {
  return seg.kind === 'arc' ? add(seg.c, fromAngle(seg.start + seg.sweep, seg.r)) : seg.b;
}

export function pointAt(seg: Segment, t: number): Vec {
  switch (seg.kind) {
    case 'line':
      return lerp(seg.a, seg.b, t);
    case 'arc':
      return add(seg.c, fromAngle(seg.start + seg.sweep * t, seg.r));
    case 'cubic': {
      const u = 1 - t;
      const a = u * u * u;
      const b = 3 * u * u * t;
      const c = 3 * u * t * t;
      const d = t * t * t;
      return {
        x: a * seg.a.x + b * seg.c1.x + c * seg.c2.x + d * seg.b.x,
        y: a * seg.a.y + b * seg.c1.y + c * seg.c2.y + d * seg.b.y,
      };
    }
  }
}

function cubicD1(seg: CubicSeg, t: number): Vec {
  const u = 1 - t;
  const a = 3 * u * u;
  const b = 6 * u * t;
  const c = 3 * t * t;
  return {
    x: a * (seg.c1.x - seg.a.x) + b * (seg.c2.x - seg.c1.x) + c * (seg.b.x - seg.c2.x),
    y: a * (seg.c1.y - seg.a.y) + b * (seg.c2.y - seg.c1.y) + c * (seg.b.y - seg.c2.y),
  };
}

function cubicD2(seg: CubicSeg, t: number): Vec {
  const u = 1 - t;
  return {
    x: 6 * u * (seg.c2.x - 2 * seg.c1.x + seg.a.x) + 6 * t * (seg.b.x - 2 * seg.c2.x + seg.c1.x),
    y: 6 * u * (seg.c2.y - 2 * seg.c1.y + seg.a.y) + 6 * t * (seg.b.y - 2 * seg.c2.y + seg.c1.y),
  };
}

/** Unit direction of travel. */
export function tangentAt(seg: Segment, t: number): Vec {
  switch (seg.kind) {
    case 'line':
      return unit(sub(seg.b, seg.a));
    case 'arc': {
      const radial = fromAngle(seg.start + seg.sweep * t);
      return seg.sweep >= 0 ? right(radial) : left(radial);
    }
    case 'cubic': {
      const d = cubicD1(seg, t);
      if (len(d) > 1e-7) return unit(d);
      // A handle of zero length has no direction of its own. Step inside the curve to find one.
      const inside = t < 0.5 ? t + 1e-3 : t - 1e-3;
      const near = cubicD1(seg, inside);
      return len(near) > 1e-9 ? unit(near) : unit(sub(seg.b, seg.a));
    }
  }
}

/** Signed curvature, 1/mm. Positive bends right. */
export function curvatureAt(seg: Segment, t: number): number {
  switch (seg.kind) {
    case 'line':
      return 0;
    case 'arc':
      return Math.sign(seg.sweep) / seg.r;
    case 'cubic': {
      const d1 = cubicD1(seg, t);
      const speed = len(d1);
      if (speed < 1e-7) return 0;
      return cross(d1, cubicD2(seg, t)) / (speed * speed * speed);
    }
  }
}

// ── Length ────────────────────────────────────────────────────────────────

const GAUSS_X = [0, 0.5384693101056831, -0.5384693101056831, 0.906179845938664, -0.906179845938664];
const GAUSS_W = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];

function cubicSpan(seg: CubicSeg, t0: number, t1: number): number {
  const half = (t1 - t0) / 2;
  const centre = (t0 + t1) / 2;
  let sum = 0;
  for (let i = 0; i < 5; i++) sum += GAUSS_W[i] * len(cubicD1(seg, centre + half * GAUSS_X[i]));
  return sum * half;
}

const TABLE_STEPS = 32;
const cubicTables = new WeakMap<CubicSeg, Float64Array>();

/** Distance travelled at each of 33 evenly spaced t values. */
function cubicTable(seg: CubicSeg): Float64Array {
  let table = cubicTables.get(seg);
  if (!table) {
    table = new Float64Array(TABLE_STEPS + 1);
    for (let i = 0; i < TABLE_STEPS; i++) {
      table[i + 1] = table[i] + cubicSpan(seg, i / TABLE_STEPS, (i + 1) / TABLE_STEPS);
    }
    cubicTables.set(seg, table);
  }
  return table;
}

export function segLength(seg: Segment): number {
  switch (seg.kind) {
    case 'line':
      return dist(seg.a, seg.b);
    case 'arc':
      return Math.abs(seg.sweep) * seg.r;
    case 'cubic':
      return cubicTable(seg)[TABLE_STEPS];
  }
}

/** Distance from the start of the segment to t. */
export function lengthTo(seg: Segment, t: number): number {
  if (seg.kind !== 'cubic') return segLength(seg) * t;
  const table = cubicTable(seg);
  const i = Math.min(TABLE_STEPS - 1, Math.max(0, Math.floor(t * TABLE_STEPS)));
  return table[i] + cubicSpan(seg, i / TABLE_STEPS, t);
}

/** The t that lies `distance` along the segment. */
export function paramAtLength(seg: Segment, distance: number): number {
  const total = segLength(seg);
  if (total <= 0) return 0;
  if (seg.kind !== 'cubic') return clamp(distance / total, 0, 1);
  if (distance <= 0) return 0;
  if (distance >= total) return 1;
  const table = cubicTable(seg);
  let lo = 0;
  let hi = TABLE_STEPS;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (table[m] <= distance) lo = m;
    else hi = m;
  }
  let t = (lo + (distance - table[lo]) / Math.max(1e-12, table[hi] - table[lo])) / TABLE_STEPS;
  for (let i = 0; i < 4; i++) {
    const speed = len(cubicD1(seg, t));
    if (speed < 1e-9) break;
    t = clamp(t - (lengthTo(seg, t) - distance) / speed, lo / TABLE_STEPS, hi / TABLE_STEPS);
  }
  return t;
}

// ── Cutting ───────────────────────────────────────────────────────────────

export function reverseSeg(seg: Segment): Segment {
  switch (seg.kind) {
    case 'line':
      return line(seg.b, seg.a);
    case 'arc':
      return arc(seg.c, seg.r, seg.start + seg.sweep, -seg.sweep);
    case 'cubic':
      return cubic(seg.b, seg.c2, seg.c1, seg.a);
  }
}

export function splitSeg(seg: Segment, t: number): [Segment, Segment] {
  switch (seg.kind) {
    case 'line': {
      const p = lerp(seg.a, seg.b, t);
      return [line(seg.a, p), line(p, seg.b)];
    }
    case 'arc':
      return [
        arc(seg.c, seg.r, seg.start, seg.sweep * t),
        arc(seg.c, seg.r, seg.start + seg.sweep * t, seg.sweep * (1 - t)),
      ];
    case 'cubic': {
      const ab = lerp(seg.a, seg.c1, t);
      const bc = lerp(seg.c1, seg.c2, t);
      const cd = lerp(seg.c2, seg.b, t);
      const abc = lerp(ab, bc, t);
      const bcd = lerp(bc, cd, t);
      const p = lerp(abc, bcd, t);
      return [cubic(seg.a, ab, abc, p), cubic(p, bcd, cd, seg.b)];
    }
  }
}

/** The part of a segment between t0 and t1. */
export function sliceSeg(seg: Segment, t0: number, t1: number): Segment {
  if (t0 <= 0 && t1 >= 1) return seg;
  if (seg.kind === 'line') return line(lerp(seg.a, seg.b, t0), lerp(seg.a, seg.b, t1));
  if (seg.kind === 'arc') return arc(seg.c, seg.r, seg.start + seg.sweep * t0, seg.sweep * (t1 - t0));
  const tail = t0 <= 0 ? seg : splitSeg(seg, t0)[1];
  return t1 >= 1 ? tail : splitSeg(tail, (t1 - t0) / (1 - t0))[0];
}

/** Moves every point of a segment through `f`, which must be a rotation, mirror, uniform scale or shift. */
export function mapSeg(seg: Segment, f: (p: Vec) => Vec): Segment {
  if (seg.kind === 'line') return line(f(seg.a), f(seg.b));
  if (seg.kind === 'cubic') return cubic(f(seg.a), f(seg.c1), f(seg.c2), f(seg.b));
  const c = f(seg.c);
  const a = f(segStart(seg));
  const quarter = f(add(seg.c, fromAngle(seg.start + Math.PI / 2, seg.r)));
  const mirrored = cross(sub(a, c), sub(quarter, c)) < 0;
  return arc(c, dist(a, c), angleOf(sub(a, c)), mirrored ? -seg.sweep : seg.sweep);
}

// ── Extent, flattening, curvature ─────────────────────────────────────────

function quadraticRoots(a: number, b: number, c: number): number[] {
  if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
  const disc = b * b - 4 * a * c;
  if (disc < 0) return [];
  const root = Math.sqrt(disc);
  return [(-b + root) / (2 * a), (-b - root) / (2 * a)];
}

export function segBounds(seg: Segment): B.Bounds {
  if (seg.kind === 'line') return B.ofPoints([seg.a, seg.b]);
  const points = [segStart(seg), segEnd(seg)];
  if (seg.kind === 'arc') {
    const lo = Math.min(seg.start, seg.start + seg.sweep);
    const hi = Math.max(seg.start, seg.start + seg.sweep);
    const quarter = Math.PI / 2;
    for (let k = Math.ceil(lo / quarter); k * quarter <= hi; k++) {
      points.push(add(seg.c, fromAngle(k * quarter, seg.r)));
    }
    return B.ofPoints(points);
  }
  for (const axis of ['x', 'y'] as const) {
    const p0 = seg.c1[axis] - seg.a[axis];
    const p1 = seg.c2[axis] - seg.c1[axis];
    const p2 = seg.b[axis] - seg.c2[axis];
    for (const t of quadraticRoots(p0 - 2 * p1 + p2, 2 * (p1 - p0), p0)) {
      if (t > 0 && t < 1) points.push(pointAt(seg, t));
    }
  }
  return B.ofPoints(points);
}

/**
 * Values of t, ending at 1, where a chain of straight pieces stays within `tolerance` of the curve.
 * The start (t = 0) is left out so consecutive segments can be joined without repeating a point.
 */
export function flattenParams(seg: Segment, tolerance = FLATTEN_MM): number[] {
  if (seg.kind === 'line') return [1];
  if (seg.kind === 'arc') {
    const step = seg.r <= tolerance ? Math.PI / 2 : 2 * Math.acos(1 - tolerance / seg.r);
    const n = Math.max(1, Math.ceil(Math.abs(seg.sweep) / step));
    return Array.from({ length: n }, (_, i) => (i + 1) / n);
  }
  const out: number[] = [];
  const walk = (piece: CubicSeg, t0: number, t1: number, depth: number): void => {
    if (depth >= 16 || (depth > 0 && isFlat(piece, tolerance))) {
      out.push(t1);
      return;
    }
    const [head, tail] = splitSeg(piece, 0.5) as [CubicSeg, CubicSeg];
    const m = (t0 + t1) / 2;
    walk(head, t0, m, depth + 1);
    walk(tail, m, t1, depth + 1);
  };
  walk(seg, 0, 1, 0);
  return out;
}

function isFlat(seg: CubicSeg, tolerance: number): boolean {
  // The curve stays inside the hull of its control points, so their distance bounds the error.
  const chord = sub(seg.b, seg.a);
  const l = len(chord);
  if (l < 1e-9) return dist(seg.a, seg.c1) <= tolerance && dist(seg.a, seg.c2) <= tolerance;
  const d1 = Math.abs(cross(chord, sub(seg.c1, seg.a))) / l;
  const d2 = Math.abs(cross(chord, sub(seg.c2, seg.a))) / l;
  if (Math.max(d1, d2) > tolerance) return false;
  const p1 = dot(chord, sub(seg.c1, seg.a)) / l;
  const p2 = dot(chord, sub(seg.c2, seg.a)) / l;
  return p1 >= -tolerance && p1 <= l + tolerance && p2 >= -tolerance && p2 <= l + tolerance;
}

/**
 * The tightest bend on a segment: its radius and where it is. Infinity for a straight line.
 *
 * A Bézier whose handle has zero length bends infinitely sharply in the last fraction of a
 * millimetre. No robot or printer can see that, so the search stops 1 mm short of such an end.
 */
export function tightest(seg: Segment): { radius: number; t: number } {
  if (seg.kind === 'line') return { radius: Infinity, t: 0.5 };
  if (seg.kind === 'arc') return { radius: seg.r, t: 0.5 };
  const total = segLength(seg);
  if (total < 1e-6) return { radius: Infinity, t: 0.5 };
  const margin = Math.min(1, total * 0.05);
  const lo = dist(seg.a, seg.c1) < 1e-6 ? paramAtLength(seg, margin) : 0;
  const hi = dist(seg.b, seg.c2) < 1e-6 ? paramAtLength(seg, total - margin) : 1;
  const k = (t: number) => Math.abs(curvatureAt(seg, t));
  const steps = 64;
  let bestT = lo;
  let best = -1;
  for (let i = 0; i <= steps; i++) {
    const t = lo + ((hi - lo) * i) / steps;
    const value = k(t);
    if (value > best) {
      best = value;
      bestT = t;
    }
  }
  let a = Math.max(lo, bestT - (hi - lo) / steps);
  let b = Math.min(hi, bestT + (hi - lo) / steps);
  for (let i = 0; i < 40; i++) {
    const m1 = a + (b - a) / 3;
    const m2 = b - (b - a) / 3;
    if (k(m1) < k(m2)) a = m1;
    else b = m2;
  }
  const refined = (a + b) / 2;
  if (k(refined) > best) {
    best = k(refined);
    bestT = refined;
  }
  return { radius: best > 1e-9 ? 1 / best : Infinity, t: bestT };
}

/** The closest point on a segment to p. */
export function nearestOnSeg(seg: Segment, p: Vec): { t: number; point: Vec; distance: number } {
  let t: number;
  if (seg.kind === 'line') {
    const d = sub(seg.b, seg.a);
    const l2 = dot(d, d);
    t = l2 < 1e-12 ? 0 : clamp(dot(sub(p, seg.a), d) / l2, 0, 1);
  } else if (seg.kind === 'arc') {
    const full = Math.PI * 2;
    const direction = Math.sign(seg.sweep) || 1;
    const offset = (((angleOf(sub(p, seg.c)) - seg.start) * direction) % full + full) % full;
    const sweep = Math.abs(seg.sweep);
    t = offset <= sweep ? offset / sweep : offset - sweep < full - offset ? 1 : 0;
  } else {
    t = nearestOnCubic(seg, p);
  }
  const point = pointAt(seg, t);
  return { t, point, distance: dist(p, point) };
}

function nearestOnCubic(seg: CubicSeg, p: Vec): number {
  const steps = 24;
  let bestT = 0;
  let best = Infinity;
  for (let i = 0; i <= steps; i++) {
    const d = dist(pointAt(seg, i / steps), p);
    if (d < best) {
      best = d;
      bestT = i / steps;
    }
  }
  let a = Math.max(0, bestT - 1 / steps);
  let b = Math.min(1, bestT + 1 / steps);
  for (let i = 0; i < 40; i++) {
    const m1 = a + (b - a) / 3;
    const m2 = b - (b - a) / 3;
    if (dist(pointAt(seg, m1), p) < dist(pointAt(seg, m2), p)) b = m2;
    else a = m1;
  }
  return (a + b) / 2;
}

/** Turns an arc into cubics of at most 45 degrees each. The error is below a micrometre at any track size. */
export function arcToCubics(seg: ArcSeg): CubicSeg[] {
  const n = Math.max(1, Math.ceil(Math.abs(seg.sweep) / (Math.PI / 4)));
  const step = seg.sweep / n;
  const k = (4 / 3) * Math.tan(step / 4) * seg.r;
  return Array.from({ length: n }, (_, i) => {
    const a0 = seg.start + step * i;
    const a1 = a0 + step;
    const a = add(seg.c, fromAngle(a0, seg.r));
    const b = add(seg.c, fromAngle(a1, seg.r));
    return cubic(a, add(a, scale(right(fromAngle(a0)), k)), sub(b, scale(right(fromAngle(a1)), k)), b);
  });
}
