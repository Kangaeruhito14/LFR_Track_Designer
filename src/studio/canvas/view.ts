/** Where on the screen the board is. All sizes on screen are CSS pixels inside the canvas. */
import * as B from '@/core/geometry/bounds';
import { type Vec, clamp } from '@/core/geometry/vec';

export interface View {
  /** Screen position of the board's top-left corner. */
  readonly x: number;
  readonly y: number;
  /** Pixels per millimetre. */
  readonly scale: number;
}

export interface Size {
  readonly w: number;
  readonly h: number;
}

/** CSS pixels per millimetre on an ordinary screen, so 100 % is roughly true size. */
export const TRUE_SIZE = 96 / 25.4;
const SMALLEST = 0.01;
const LARGEST = 40;

export const toScreen = (v: View, p: Vec): Vec => ({ x: v.x + p.x * v.scale, y: v.y + p.y * v.scale });
export const toWorld = (v: View, p: Vec): Vec => ({ x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale });

/** Zooms and keeps the point under the pointer where it is. */
export function zoomAt(v: View, at: Vec, factor: number): View {
  const scale = clamp(v.scale * factor, SMALLEST, LARGEST);
  const k = scale / v.scale;
  return { scale, x: at.x - (at.x - v.x) * k, y: at.y - (at.y - v.y) * k };
}

export function fit(box: B.Bounds, size: Size, padding: number): View {
  const [w, h] = [Math.max(B.width(box), 1), Math.max(B.height(box), 1)];
  const scale = clamp(Math.min((size.w - 2 * padding) / w, (size.h - 2 * padding) / h), SMALLEST, LARGEST);
  const c = B.center(box);
  return { scale, x: size.w / 2 - c.x * scale, y: size.h / 2 - c.y * scale };
}

/** Moves the view only as far as needed to show a point well inside the canvas. */
export function reveal(v: View, p: Vec, size: Size, margin = 80): View {
  const at = toScreen(v, p);
  const dx = at.x < margin ? margin - at.x : at.x > size.w - margin ? size.w - margin - at.x : 0;
  const dy = at.y < margin ? margin - at.y : at.y > size.h - margin ? size.h - margin - at.y : 0;
  return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
}

/** The next round number of millimetres that is at least this many pixels wide. */
export function roundStep(scale: number, leastPx: number): number {
  const least = leastPx / scale;
  const power = 10 ** Math.floor(Math.log10(least));
  return [1, 2, 5, 10].map((k) => k * power).find((step) => step >= least - 1e-9)!;
}

/** Distance between the grid lines that are drawn: the real grid, thinned out until it is readable. */
export function gridStep(gridMm: number, scale: number): number {
  let step = gridMm;
  for (const k of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]) {
    step = gridMm * k;
    if (step * scale >= 9) break;
  }
  return step;
}
