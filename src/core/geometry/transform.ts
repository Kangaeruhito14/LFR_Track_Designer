/**
 * Moves, turns, flips and uniform scaling.
 *
 * These are the only transforms the editor applies, because they are the ones that keep circles
 * circular and line widths honest. They are always baked into coordinates and never stored.
 */
import { type Vec, rotate, toRad } from './vec';

/** p → scale · turn(flip(p)) + (dx, dy), where flip negates y. */
export interface Similarity {
  readonly angleDeg: number;
  readonly scale: number;
  readonly flip: boolean;
  readonly dx: number;
  readonly dy: number;
}

export function applySimilarity(t: Similarity, p: Vec): Vec {
  const q = rotate(t.flip ? { x: p.x, y: -p.y } : p, toRad(t.angleDeg));
  return { x: q.x * t.scale + t.dx, y: q.y * t.scale + t.dy };
}

/** Builds the transform that does its work around `about`, leaving that point where it is. */
function around(about: Vec, angleDeg: number, scale: number, flip: boolean): Similarity {
  const moved = applySimilarity({ angleDeg, scale, flip, dx: 0, dy: 0 }, about);
  return { angleDeg, scale, flip, dx: about.x - moved.x, dy: about.y - moved.y };
}

export const moveBy = (dx: number, dy: number): Similarity => ({ angleDeg: 0, scale: 1, flip: false, dx, dy });
export const turnAbout = (about: Vec, angleDeg: number): Similarity => around(about, angleDeg, 1, false);
export const scaleAbout = (about: Vec, scale: number): Similarity => around(about, 0, scale, false);
/** 'x' swaps left and right, 'y' swaps top and bottom. */
export const flipAbout = (about: Vec, axis: 'x' | 'y'): Similarity => around(about, axis === 'x' ? 180 : 0, 1, true);

/** The angle of something that pointed at `angleDeg` before the transform. */
export function turnedAngle(t: Similarity, angleDeg: number): number {
  return tidyAngle(t.flip ? t.angleDeg - angleDeg : t.angleDeg + angleDeg);
}

/** Brings an angle into (-180, 180] and rounds away dust. */
export function tidyAngle(angleDeg: number): number {
  let a = angleDeg % 360;
  if (a <= -180) a += 360;
  if (a > 180) a -= 360;
  a = Math.round(a * 1e6) / 1e6;
  return a === 0 || a === -180 ? Math.abs(a) : a;
}
