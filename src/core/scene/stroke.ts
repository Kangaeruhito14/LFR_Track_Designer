/** How far the ink of a stroke really reaches: its sides, the tips of its corners, and round ends. */
import * as B from '../geometry/bounds';
import { type Segment, arc, flattenParams, pointAt, segBounds, segEnd, segLength, segStart, tangentAt } from '../geometry/segment';
import { EPSILON_MM } from '../geometry/tolerance';
import { type Vec, addScaled, cross, dot, right, sub, unit } from '../geometry/vec';
import { MITER_LIMIT, type ShapeNode, type Stroke } from './nodes';

/** The outside of a corner: where the two sides end, and the tip between them. Null when the line goes straight on. */
export function outerCorner(p: Vec, before: Vec, after: Vec, widthMm: number): { a: Vec; b: Vec; tip: Vec | null } | null {
  const turn = cross(before, after);
  const straight = dot(before, after);
  if (Math.abs(turn) < 1e-9 && straight > 0) return null;
  const h = widthMm / 2;
  const side = turn > 0 ? -h : h;
  const a = addScaled(p, right(before), side);
  const b = addScaled(p, right(after), side);
  // cos of half the change of direction; its inverse is the length of the tip over half the line width.
  const c = Math.sqrt(Math.max(0, (1 + straight) / 2));
  const tip = c > 1 / MITER_LIMIT ? addScaled(p, unit({ x: a.x + b.x - 2 * p.x, y: a.y + b.y - 2 * p.y }), h / c) : null;
  return { a, b, tip };
}

/** The box around a piece of line with its width. Exact for straight pieces and arcs. */
function sidesOf(seg: Segment, h: number): B.Bounds {
  if (seg.kind === 'arc') {
    const inner = seg.r - h;
    // In a bend tighter than half the line, the inner side comes out behind the centre.
    const inside = inner >= 0 ? { ...seg, r: inner } : { ...seg, r: -inner, start: seg.start + Math.PI };
    return B.union(segBounds({ ...seg, r: seg.r + h }), segBounds(inside));
  }
  const stops = seg.kind === 'line' ? [0, 1] : [0, ...flattenParams(seg)];
  return B.ofPoints(stops.flatMap((t) => {
    const p = pointAt(seg, t);
    const across = right(tangentAt(seg, t));
    return [addScaled(p, across, h), addScaled(p, across, -h)];
  }));
}

function cornerOf(p: Vec, before: Vec, after: Vec, stroke: Stroke): B.Bounds | null {
  const corner = outerCorner(p, before, after, stroke.widthMm);
  if (!corner) return null;
  if (stroke.join !== 'round') return corner.tip && B.ofPoints([corner.tip]);
  const [a, b] = [sub(corner.a, p), sub(corner.b, p)];
  return segBounds(arc(p, stroke.widthMm / 2, Math.atan2(a.y, a.x), Math.atan2(cross(a, b), dot(a, b))));
}

export interface InkBox {
  readonly box: B.Bounds;
  /** The part of the line it belongs to, for pointing at it. */
  readonly points: readonly Vec[];
}

/** Boxes that together reach exactly as far as the ink of a shape. */
export function* inkBoxes(shape: ShapeNode): Generator<InkBox> {
  for (const { segs: all, closed } of shape.contours) {
    const segs = all.filter((s) => segLength(s) > EPSILON_MM);
    if (shape.fill) yield { box: segs.reduce((b, s) => B.union(b, segBounds(s)), B.EMPTY), points: segs.map(segStart) };
    const { stroke } = shape;
    if (!stroke) continue;
    for (const [i, seg] of segs.entries()) {
      const points = [segStart(seg), ...(seg.kind === 'line' ? [] : flattenParams(seg).map((t) => pointAt(seg, t))), segEnd(seg)];
      yield { box: sidesOf(seg, stroke.widthMm / 2), points };
      const next = segs[i + 1] ?? (closed ? segs[0] : undefined);
      const corner = next && cornerOf(segEnd(seg), tangentAt(seg, 1), tangentAt(next, 0), stroke);
      if (corner) yield { box: corner, points: [segEnd(seg)] };
    }
  }
}
