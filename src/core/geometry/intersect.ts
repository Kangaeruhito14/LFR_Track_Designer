/** Where paths cross, themselves or each other. */
import type { Polyline } from './path';
import { gridOf } from './spatial';
import { type Vec, cross, dist, sub } from './vec';

export interface Hit {
  readonly point: Vec;
  /** Distance along the first path. */
  readonly sA: number;
  /** Distance along the second path (the same path again for a self-crossing). */
  readonly sB: number;
}

/** Fractions along a-b and c-d where the two pieces meet, or null. Parallel pieces never meet. */
function meet(a: Vec, b: Vec, c: Vec, d: Vec): [number, number] | null {
  const r = sub(b, a);
  const q = sub(d, c);
  const denominator = cross(r, q);
  const scale = Math.hypot(r.x, r.y) * Math.hypot(q.x, q.y);
  if (scale === 0 || Math.abs(denominator) < 1e-9 * scale) return null;
  const ac = sub(c, a);
  const t = cross(ac, q) / denominator;
  const u = cross(ac, r) / denominator;
  const e = 1e-9;
  return t >= -e && t <= 1 + e && u >= -e && u <= 1 + e ? [t, u] : null;
}

/** Two hits this close together, on both paths, are one crossing seen twice at a joint, mm. */
const SAME_HIT = 0.1;

/** Is this the same place on a path? On a closed path of length `loop`, its end is its start. */
function samePlace(a: number, b: number, loop: number): boolean {
  const apart = Math.abs(a - b);
  return apart < SAME_HIT || (loop > 0 && loop - apart < SAME_HIT);
}

function pushUnique(hits: Hit[], hit: Hit, loopA: number, loopB: number, self = false): void {
  for (const other of hits) {
    if (samePlace(other.sA, hit.sA, loopA) && samePlace(other.sB, hit.sB, loopB)) return;
    if (self && samePlace(other.sA, hit.sB, loopA) && samePlace(other.sB, hit.sA, loopA)) return;
  }
  hits.push(hit);
}

const loopLength = (poly: Polyline): number => (poly.closed ? poly.s[poly.s.length - 1] ?? 0 : 0);

/** Every crossing of two paths, or the first `limit` of them. */
export function crossings(a: Polyline, b: Polyline, limit = Infinity): Hit[] {
  const hits: Hit[] = [];
  const grid = gridOf(b);
  for (let i = 0; i < a.points.length - 1 && hits.length < limit; i++) {
    const p = a.points[i];
    const p2 = a.points[i + 1];
    for (const j of grid.near(p, p2)) {
      const m = meet(p, p2, b.points[j], b.points[j + 1]);
      if (!m) continue;
      pushUnique(hits, {
        point: { x: p.x + (p2.x - p.x) * m[0], y: p.y + (p2.y - p.y) * m[0] },
        sA: a.s[i] + (a.s[i + 1] - a.s[i]) * m[0],
        sB: b.s[j] + (b.s[j + 1] - b.s[j]) * m[1],
      }, loopLength(a), loopLength(b));
    }
  }
  return hits.sort((x, y) => x.sA - y.sA);
}

export function selfCrossings(a: Polyline, limit = Infinity): Hit[] {
  const hits: Hit[] = [];
  const grid = gridOf(a);
  const last = a.points.length - 2;
  const loop = loopLength(a);
  for (let i = 0; i <= last && hits.length < limit; i++) {
    const p = a.points[i];
    const p2 = a.points[i + 1];
    for (const j of grid.near(p, p2)) {
      // Neighbouring pieces share a point, which is not a crossing. Neither is the closing joint.
      if (j <= i + 1 || (a.closed && i === 0 && j === last)) continue;
      const m = meet(p, p2, a.points[j], a.points[j + 1]);
      if (!m) continue;
      const sA = a.s[i] + (a.s[i + 1] - a.s[i]) * m[0];
      const sB = a.s[j] + (a.s[j + 1] - a.s[j]) * m[1];
      if (samePlace(sA, sB, loop)) continue;
      pushUnique(hits, {
        point: { x: p.x + (p2.x - p.x) * m[0], y: p.y + (p2.y - p.y) * m[0] },
        sA,
        sB,
      }, loop, loop, true);
    }
  }
  return hits.sort((x, y) => x.sA - y.sA);
}

/** Even-odd test: is p inside the closed outline? */
export function insideOutline(outline: readonly Vec[], p: Vec): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i];
    const b = outline[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Shortest distance from p to a chain of straight pieces. */
export function distanceToChain(chain: readonly Vec[], p: Vec): number {
  let best = Infinity;
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i];
    const d = sub(chain[i + 1], a);
    const l2 = d.x * d.x + d.y * d.y;
    const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / l2));
    best = Math.min(best, dist(p, { x: a.x + d.x * t, y: a.y + d.y * t }));
  }
  return best;
}
