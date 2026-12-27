/** Lines as shapes: their ink, their ends, and the blocks behind inverted stretches. */
import type { HexColor, TrackDocument } from '../document/types';
import type { TrackPath } from '../document/paths';
import { pointAtS, slicePath } from '../geometry/path';
import { type Segment, line } from '../geometry/segment';
import { EPSILON_MM } from '../geometry/tolerance';
import { addScaled } from '../geometry/vec';
import { type Stretch, inkOf } from './ink';
import { type Contour, type ShapeNode, circle } from './nodes';

/** The curve under one stretch. A square end is simply half a line width longer. */
function contourOf(path: TrackPath, stretch: Stretch): Contour {
  if (stretch.loop) return { segs: slicePath(path.path, 0, path.path.length), closed: true };
  const segs: Segment[] = slicePath(path.path, stretch.s0, stretch.s1);
  if (path.cap === 'square' && !path.path.closed) {
    const half = stretch.widthMm / 2;
    if (stretch.s0 < EPSILON_MM) {
      const { point, tangent } = pointAtS(path.path, 0);
      segs.unshift(line(addScaled(point, tangent, -half), point));
    }
    if (stretch.s1 > path.path.length - EPSILON_MM) {
      const { point, tangent } = pointAtS(path.path, path.path.length);
      segs.push(line(point, addScaled(point, tangent, half)));
    }
  }
  return { segs, closed: false };
}

function strokes(path: TrackPath, stretches: readonly Stretch[], color: HexColor, width: (s: Stretch) => number): ShapeNode[] {
  const byWidth = new Map<number, Contour[]>();
  for (const s of stretches) {
    const w = width(s);
    if (w <= 0) continue;
    const list = byWidth.get(w) ?? [];
    list.push(contourOf(path, s));
    byWidth.set(w, list);
  }
  return [...byWidth].map(([widthMm, contours]) => ({
    kind: 'shape', id: path.elementId, contours, stroke: { color, widthMm, join: path.join === 'round' ? 'round' : 'miter' },
  }));
}

/** Round ends are discs on the ends of the line. */
function roundEnds(path: TrackPath, stretches: readonly Stretch[], color: HexColor): ShapeNode[] {
  if (path.cap !== 'round' || path.path.closed) return [];
  const discs = stretches.flatMap((s): Contour[] => [
    ...(s.s0 < EPSILON_MM ? [circle(pointAtS(path.path, 0).point, s.widthMm / 2)] : []),
    ...(s.s1 > path.path.length - EPSILON_MM ? [circle(pointAtS(path.path, path.path.length).point, s.widthMm / 2)] : []),
  ]);
  return discs.length > 0 ? [{ kind: 'shape', id: path.elementId, contours: discs, fill: color }] : [];
}

/** All the ink of a line in one colour. */
export function lineShapes(doc: TrackDocument, path: TrackPath, color: HexColor): ShapeNode[] {
  const ink = inkOf(doc, path).filter((s) => s.widthMm > 0);
  return [...strokes(path, ink, color, (s) => s.widthMm), ...roundEnds(path, ink, color)];
}

/** The dark blocks of inverted stretches, with the light line on them. */
export function invertedShapes(doc: TrackDocument, path: TrackPath): ShapeNode[] {
  const inverted = inkOf(doc, path).filter((s) => s.bandMm !== undefined);
  if (inverted.length === 0) return [];
  // The block goes on behind gaps in the light line.
  const blocks: Stretch[] = [];
  for (const s of inverted) {
    const last = blocks[blocks.length - 1];
    if (last && Math.abs(last.s1 - s.s0) < EPSILON_MM && last.bandMm === s.bandMm) blocks[blocks.length - 1] = { ...last, s1: s.s1 };
    else blocks.push(s);
  }
  return [
    ...strokes(path, blocks, doc.line.color, (s) => s.bandMm ?? 0),
    ...strokes(path, inverted, doc.board.color, (s) => s.widthMm),
  ];
}
