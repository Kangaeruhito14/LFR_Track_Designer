/**
 * Plane vectors, in millimetres.
 *
 * Axes follow the screen: x grows to the right, y grows down. A positive angle therefore turns
 * clockwise as seen on screen, and "right" means the right-hand side of a robot driving along.
 */
export interface Vec {
  readonly x: number;
  readonly y: number;
}

export const vec = (x: number, y: number): Vec => ({ x, y });
export const ZERO: Vec = { x: 0, y: 0 };

export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
export const addScaled = (a: Vec, b: Vec, k: number): Vec => ({ x: a.x + b.x * k, y: a.y + b.y * k });
export const lerp = (a: Vec, b: Vec, t: number): Vec => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
export const mid = (a: Vec, b: Vec): Vec => lerp(a, b, 0.5);

export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
/** Positive when b lies clockwise (to the right) of a. */
export const cross = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x;

export const len = (a: Vec): number => Math.hypot(a.x, a.y);
export const dist = (a: Vec, b: Vec): number => Math.hypot(b.x - a.x, b.y - a.y);

/** Unit vector in the direction of a, or `fallback` when a has no direction. */
export function unit(a: Vec, fallback: Vec = { x: 1, y: 0 }): Vec {
  const l = len(a);
  return l > 1e-12 ? { x: a.x / l, y: a.y / l } : fallback;
}

/** A quarter turn clockwise: the right-hand side of travel. */
export const right = (a: Vec): Vec => ({ x: -a.y, y: a.x });
/** A quarter turn anticlockwise: the left-hand side of travel. */
export const left = (a: Vec): Vec => ({ x: a.y, y: -a.x });

export function rotate(a: Vec, radians: number): Vec {
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}

export const rotateAbout = (p: Vec, pivot: Vec, radians: number): Vec =>
  add(pivot, rotate(sub(p, pivot), radians));

export const angleOf = (a: Vec): number => Math.atan2(a.y, a.x);
export const fromAngle = (radians: number, length = 1): Vec => ({
  x: Math.cos(radians) * length,
  y: Math.sin(radians) * length,
});

/** Signed angle that turns direction a onto direction b, in (-pi, pi]. Positive turns right. */
export const turnBetween = (a: Vec, b: Vec): number => Math.atan2(cross(a, b), dot(a, b));

/** The angle between two directions, without a sign. Radians, 0 to π. */
export const angleBetween = (a: Vec, b: Vec): number => Math.abs(turnBetween(a, b));

/** Folds an angle into (-pi, pi]. */
export function wrapAngle(radians: number): number {
  let a = radians % (Math.PI * 2);
  if (a <= -Math.PI) a += Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  return a;
}

export const toDeg = (radians: number): number => (radians * 180) / Math.PI;
export const toRad = (degrees: number): number => (degrees * Math.PI) / 180;

export const clamp = (value: number, low: number, high: number): number =>
  value < low ? low : value > high ? high : value;

/** Rounds away floating-point dust, so stored coordinates stay readable. A tenth of a micrometre is plenty. */
export const tidy = (value: number): number => {
  const r = Math.round(value * 10000) / 10000;
  return r === 0 ? 0 : r;
};
export const tidyVec = (a: Vec): Vec => ({ x: tidy(a.x), y: tidy(a.y) });
