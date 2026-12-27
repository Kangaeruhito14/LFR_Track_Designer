/** Transforms as other programs write them: six numbers, any combination of turning, scaling and skewing. */
import { arcToCubics, cubic, line, mapSeg } from '../geometry/segment';
import type { Vec } from '../geometry/vec';
import type { Contour } from '../scene/nodes';

/** x' = a·x + c·y + e and y' = b·x + d·y + f */
export type Affine = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

export const IDENTITY: Affine = [1, 0, 0, 1, 0, 0];

/** Does `inner` first, then `outer`. */
export const compose = (outer: Affine, inner: Affine): Affine => {
  const [a, b, c, d, e, f] = outer;
  const [p, q, r, s, t, u] = inner;
  return [a * p + c * q, b * p + d * q, a * r + c * s, b * r + d * s, a * t + c * u + e, b * t + d * u + f];
};

export const applyAffine = ([a, b, c, d, e, f]: Affine, p: Vec): Vec => ({ x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f });

/** How much lengths grow. For uneven scaling, the average of both directions. */
export const scaleOf = ([a, b, c, d]: Affine): number => Math.sqrt(Math.abs(a * d - b * c));

/** True when circles stay circles. */
export function keepsCircles([a, b, c, d]: Affine): boolean {
  const size = Math.hypot(a, b) + Math.hypot(c, d);
  return size > 0 && Math.min(Math.hypot(a - d, b + c), Math.hypot(a + d, b - c)) < 1e-4 * size;
}

export function mapContour(contour: Contour, m: Affine): Contour {
  const f = (p: Vec) => applyAffine(m, p);
  const round = keepsCircles(m);
  return {
    closed: contour.closed,
    segs: contour.segs.flatMap((seg) => {
      if (seg.kind === 'line') return [line(f(seg.a), f(seg.b))];
      if (seg.kind === 'arc' && round) return [mapSeg(seg, f)];
      return (seg.kind === 'arc' ? arcToCubics(seg) : [seg]).map((s) => cubic(f(s.a), f(s.c1), f(s.c2), f(s.b)));
    }),
  };
}
