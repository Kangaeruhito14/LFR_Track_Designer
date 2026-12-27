/**
 * Joins two ends with bends of one exact radius and the straight between them.
 *
 * This is the classic shortest path for something that can only turn so tightly: bend, straight,
 * bend. It is what "close this lap with 150 mm corners" means, and the result obeys the radius
 * by construction.
 */
import { type Vec, add, fromAngle, len, sub, wrapAngle } from './vec';

export interface Bend {
  readonly radius: number;
  /** Radians. Positive turns right. */
  readonly sweep: number;
}

export interface Connection {
  readonly first: Bend;
  readonly straight: number;
  readonly second: Bend;
  readonly length: number;
}

const FULL = 2 * Math.PI;

/** Angle to travel around a circle, always in its own direction. */
function sweepTo(from: number, to: number, side: 1 | -1): number {
  let a = (wrapAngle(to - from) * side) % FULL;
  if (a < 0) a += FULL;
  if (a > FULL - 1e-7) a = 0;
  return a * side;
}

/** Every way to do it, shortest first. Empty only when the radius is not positive. */
export function connections(
  start: Vec, startAngle: number, end: Vec, endAngle: number, radius: number,
): Connection[] {
  const found: Connection[] = [];
  if (!(radius > 0)) return found;
  for (const a of [1, -1] as const) {
    for (const b of [1, -1] as const) {
      const ca = add(start, fromAngle(startAngle + (a * Math.PI) / 2, radius));
      const cb = add(end, fromAngle(endAngle + (b * Math.PI) / 2, radius));
      const d = sub(cb, ca);
      const gap = len(d);
      const towards = Math.atan2(d.y, d.x);
      let heading: number;
      let straight: number;
      if (a === b) {
        heading = gap < 1e-9 ? startAngle : towards;
        straight = gap;
      } else {
        // The straight crosses between the circles, so they must not overlap.
        if (gap < 2 * radius) continue;
        straight = Math.sqrt(gap * gap - 4 * radius * radius);
        heading = towards + a * Math.asin((2 * radius) / gap);
      }
      const first = sweepTo(startAngle, heading, a);
      const second = sweepTo(heading, endAngle, b);
      found.push({
        first: { radius, sweep: first },
        straight,
        second: { radius, sweep: second },
        length: Math.abs(first) * radius + straight + Math.abs(second) * radius,
      });
    }
  }
  return found.sort((x, y) => x.length - y.length);
}
