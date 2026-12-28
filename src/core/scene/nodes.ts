/**
 * The display list: what a track looks like, in millimetres, without saying how to draw it.
 *
 * The canvas, the SVG file, the PDF, the PNG and the test drive all start from the same list, so
 * they cannot disagree. It is kept deliberately small: every line end is cut flat, dashes are
 * separate pieces, and text is the only thing with a font.
 */
import type { HexColor, Id } from '../document/types';
import { type Segment, arc, line } from '../geometry/segment';
import { type Vec, addScaled, right } from '../geometry/vec';

/** Curves laid end to end. */
export interface Contour {
  readonly segs: readonly Segment[];
  readonly closed: boolean;
}

export interface Stroke {
  readonly color: HexColor;
  readonly widthMm: number;
  readonly join: 'miter' | 'round';
}

/** Corners sharper than about 11.5° are cut off instead of growing a long spike. SVG and PDF both use this. */
export const MITER_LIMIT = 10;

export interface ShapeNode {
  readonly kind: 'shape';
  /** The element it was drawn from. */
  readonly id: Id;
  readonly contours: readonly Contour[];
  readonly fill?: HexColor;
  readonly stroke?: Stroke;
  readonly opacity?: number;
}

export interface TextNode {
  readonly kind: 'text';
  readonly id: Id;
  /** Where the baseline of the first line starts, ends or has its middle, depending on `align`. */
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly text: string;
  readonly sizeMm: number;
  readonly align: 'start' | 'middle' | 'end';
  readonly bold: boolean;
  readonly color: HexColor;
}

export interface ImageNode {
  readonly kind: 'image';
  readonly id: Id;
  readonly assetId: Id;
  readonly x: number;
  readonly y: number;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly rotation: number;
  /** Left and right are swapped, before it is turned. */
  readonly mirrored?: boolean;
  readonly opacity: number;
}

/** Draws its children only inside an outline. */
export interface ClipNode {
  readonly kind: 'clip';
  readonly id: Id;
  readonly outline: Contour;
  readonly children: readonly ShapeNode[];
}

export type SceneNode = ShapeNode | TextNode | ImageNode | ClipNode;

export interface Scene {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly background: HexColor;
  /** In painting order. */
  readonly nodes: readonly SceneNode[];
}

// ── Building blocks ───────────────────────────────────────────────────────

export function polygon(points: readonly Vec[]): Contour {
  return { closed: true, segs: points.map((p, i) => line(p, points[(i + 1) % points.length])) };
}

export const polyline = (points: readonly Vec[]): Contour =>
  ({ closed: false, segs: points.slice(1).map((p, i) => line(points[i], p)) });

export const circle = (c: Vec, r: number): Contour =>
  ({ closed: true, segs: [arc(c, r, 0, Math.PI), arc(c, r, Math.PI, Math.PI)] });

/** Turns "this far ahead, this far to the right" into a point on the board. */
export const frame = (origin: Vec, heading: Vec) => (along: number, across: number): Vec =>
  addScaled(addScaled(origin, heading, along), right(heading), across);

export function box(origin: Vec, heading: Vec, alongMm: number, acrossMm: number): Contour {
  const at = frame(origin, heading);
  const [a, b] = [alongMm / 2, acrossMm / 2];
  return polygon([at(-a, -b), at(a, -b), at(a, b), at(-a, b)]);
}
