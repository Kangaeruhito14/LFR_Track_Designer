import type { Vec } from './vec';

/** An axis-aligned rectangle. `EMPTY` contains nothing and is the identity for `union`. */
export interface Bounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export const EMPTY: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

export const isEmpty = (b: Bounds): boolean => b.maxX < b.minX || b.maxY < b.minY;
export const width = (b: Bounds): number => (isEmpty(b) ? 0 : b.maxX - b.minX);
export const height = (b: Bounds): number => (isEmpty(b) ? 0 : b.maxY - b.minY);
export const center = (b: Bounds): Vec => ({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 });

export const rect = (x: number, y: number, w: number, h: number): Bounds => ({
  minX: Math.min(x, x + w),
  minY: Math.min(y, y + h),
  maxX: Math.max(x, x + w),
  maxY: Math.max(y, y + h),
});

export function ofPoints(points: Iterable<Vec>): Bounds {
  let { minX, minY, maxX, maxY } = EMPTY;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export const union = (a: Bounds, b: Bounds): Bounds => ({
  minX: Math.min(a.minX, b.minX),
  minY: Math.min(a.minY, b.minY),
  maxX: Math.max(a.maxX, b.maxX),
  maxY: Math.max(a.maxY, b.maxY),
});

export const expand = (b: Bounds, by: number): Bounds =>
  isEmpty(b) ? b : { minX: b.minX - by, minY: b.minY - by, maxX: b.maxX + by, maxY: b.maxY + by };

export const overlaps = (a: Bounds, b: Bounds): boolean =>
  a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;

export const contains = (b: Bounds, p: Vec): boolean =>
  p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;

export const containsBounds = (outer: Bounds, inner: Bounds): boolean =>
  inner.minX >= outer.minX && inner.maxX <= outer.maxX && inner.minY >= outer.minY && inner.maxY <= outer.maxY;
