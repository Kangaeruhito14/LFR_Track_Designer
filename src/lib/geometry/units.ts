/**
 * Units — the document is millimetre-native.
 *
 * Every coordinate the geometry kernel produces is in millimetres of REAL TRACK,
 * never pixels. Pixels only exist at the moment something is drawn to a screen,
 * and that conversion lives in the renderer, not here. This is what makes
 * "3 m arena", "20 mm line width" and "minimum radius 150 mm" meaningful rather
 * than decorative (LFR_Track.md §37, §38).
 */

export type Unit = 'mm' | 'cm' | 'm' | 'inch';

/** How many millimetres one of each unit is worth. */
const MM_PER: Record<Unit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  inch: 25.4,
};

export function toMm(value: number, from: Unit): number {
  return value * MM_PER[from];
}

export function fromMm(mm: number, to: Unit): number {
  return mm / MM_PER[to];
}

export function convert(value: number, from: Unit, to: Unit): number {
  return fromMm(toMm(value, from), to);
}

/**
 * A drawing scale such as "1:10" — the ratio between the drawing and the real
 * world. `1:1` is actual size; `1:10` means ten real millimetres per drawn one.
 */
export interface Scale {
  /** Drawing side of the ratio. Almost always 1. */
  numerator: number;
  /** Real-world side. 10 for 1:10. */
  denominator: number;
}

export const ACTUAL_SIZE: Scale = { numerator: 1, denominator: 1 };

export function parseScale(text: string): Scale {
  const m = /^\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!m) throw new Error(`Not a scale: "${text}" (expected something like "1:10")`);
  const numerator = Number(m[1]);
  const denominator = Number(m[2]);
  if (numerator <= 0 || denominator <= 0) {
    throw new Error(`Scale parts must be positive: "${text}"`);
  }
  return { numerator, denominator };
}

export function formatScale(scale: Scale): string {
  return `${trim(scale.numerator)}:${trim(scale.denominator)}`;
}

/** Real millimetres -> millimetres as drawn at this scale. */
export function realToDrawn(mm: number, scale: Scale): number {
  return (mm * scale.numerator) / scale.denominator;
}

/** Millimetres as drawn -> real millimetres. */
export function drawnToReal(mm: number, scale: Scale): number {
  return (mm * scale.denominator) / scale.numerator;
}

/**
 * Format a length for display. Engineering readouts want a fixed number of
 * decimals so digits stay in column.
 *
 * Deliberately a plain ASCII space, not the typographic thin space: these
 * strings get copied into spreadsheets, filenames and CSV exports, and an
 * exotic codepoint there is a support ticket. Tighten the gap with CSS
 * (`word-spacing`) at the point of display instead.
 */
export function formatLength(mm: number, unit: Unit = 'mm', decimals?: number): string {
  const value = fromMm(mm, unit);
  const dp = decimals ?? DEFAULT_DECIMALS[unit];
  return `${value.toFixed(dp)} ${unit}`;
}

const DEFAULT_DECIMALS: Record<Unit, number> = { mm: 1, cm: 2, m: 3, inch: 3 };

function trim(n: number): string {
  return Number.isInteger(n) ? String(n) : String(n);
}
