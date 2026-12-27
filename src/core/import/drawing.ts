/**
 * What an importer found in a file, and how it becomes lines and areas.
 *
 * Other programs draw a bend as free curves. Here they are recognised as the arcs they were meant to
 * be, and a bend between two straight lines becomes one corner with a radius. That is what makes an
 * imported track measurable and pleasant to edit.
 */
import { LAYER } from '../document/create';
import { newId } from '../document/ids';
import type { Dash, LineCap, LineJoin, MarkerKind, TrackElement } from '../document/types';
import { luminance } from '../color';
import { insideOutline } from '../geometry/intersect';
import { type PathNode, type PathShape, flattenSegments, makeNode } from '../geometry/path';
import {
  type ArcSeg, type CubicSeg, type Segment, arc, arcThrough, bulgeOf, line, pointAt, segEnd, segLength, segStart, tangentAt,
} from '../geometry/segment';
import { type Vec, addScaled, angleBetween, angleOf, dist, sub, toDeg, toRad } from '../geometry/vec';
import type { Contour } from '../scene/nodes';
import { type Affine, mapContour, scaleOf } from './affine';

export interface DrawnShape {
  readonly contours: readonly Contour[];
  readonly stroke?: { readonly color: string; readonly widthMm: number; readonly cap: LineCap; readonly join: LineJoin; readonly dash?: Dash };
  readonly fill?: string;
}

export interface DrawnMarker {
  readonly kind: MarkerKind;
  readonly at: Vec;
  readonly rotation: number;
  readonly alongMm: number;
  readonly acrossMm: number;
}

export interface Drawing {
  readonly widthMm: number;
  readonly heightMm: number;
  /** False when the file does not say how large it is, and a size was assumed. */
  readonly sized: boolean;
  readonly shapes: readonly DrawnShape[];
  readonly markers: readonly DrawnMarker[];
  /** What was left out or guessed, in words. */
  readonly notes: readonly string[];
}

/** Half a degree. Drawing programs round coordinates, so tangents are never exact. */
const SAME_DIRECTION = toRad(0.5);

/** Converting units leaves dust such as 99.99999999999997. A ten-thousandth of a millimetre is plenty. */
const tidy = (v: number): number => Math.round(v * 1e4) / 1e4 + 0;
const tidyVec = (v: Vec): Vec => ({ x: tidy(v.x), y: tidy(v.y) });

/** The line or arc a free curve stands for, or the curve itself. */
function simplest(seg: CubicSeg): Segment {
  const chord = dist(seg.a, seg.b);
  if (chord > 1e-6) {
    const off = [0.25, 0.5, 0.75].map((t) => {
      const p = pointAt(seg, t);
      return Math.abs((p.x - seg.a.x) * (seg.b.y - seg.a.y) - (p.y - seg.a.y) * (seg.b.x - seg.a.x)) / chord;
    });
    if (Math.max(...off) < Math.max(0.005, chord * 1e-5)) return line(seg.a, seg.b);
  }
  const round = arcThrough(seg.a, pointAt(seg, 0.5), seg.b);
  if (!round || round.r > 100_000 || Math.abs(round.sweep) > Math.PI * 1.1) return seg;
  const tolerance = Math.max(0.02, round.r * 4e-4);
  for (const t of [0.1, 0.2, 0.3, 0.4, 0.6, 0.7, 0.8, 0.9]) {
    if (Math.abs(dist(pointAt(seg, t), round.c) - round.r) > tolerance) return seg;
  }
  const straight = [0, 1].every((t) => angleBetween(tangentAt(seg, t), tangentAt(round, t)) < SAME_DIRECTION * 2);
  return straight ? round : seg;
}

/** Joins neighbours that continue each other: two halves of one line, or two quarters of one circle. */
function merge(a: Segment, b: Segment): Segment | null {
  if (a.kind === 'line' && b.kind === 'line') {
    return angleBetween(sub(a.b, a.a), sub(b.b, b.a)) < 1e-4 ? line(a.a, b.b) : null;
  }
  if (a.kind !== 'arc' || b.kind !== 'arc' || Math.sign(a.sweep) !== Math.sign(b.sweep)) return null;
  const slack = Math.max(0.05, a.r * 1e-3);
  if (Math.abs(a.r - b.r) > slack || dist(a.c, b.c) > slack || Math.abs(a.sweep + b.sweep) > Math.PI * 1.001) return null;
  return arc(a.c, a.r, a.start, a.sweep + b.sweep);
}

/** Lines and arcs where possible, as few as possible. */
export function tidySegments(segs: readonly Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const raw of segs) {
    if (segLength(raw) < 1e-4) continue;
    const seg = raw.kind === 'cubic' ? simplest(raw) : raw;
    const joined = out.length > 0 ? merge(out[out.length - 1], seg) : null;
    if (joined) out[out.length - 1] = joined;
    else out.push(seg);
  }
  return out;
}

/** The corner that a bend between two straight lines rounds off, or null when it is no such bend. */
function cornerOf(before: Segment, bend: Segment, after: Segment): { at: Vec; radius: number } | null {
  if (before.kind !== 'line' || bend.kind !== 'arc' || after.kind !== 'line' || Math.abs(bend.sweep) > toRad(165)) return null;
  const smooth = angleBetween(tangentAt(before, 1), tangentAt(bend, 0)) < SAME_DIRECTION && angleBetween(tangentAt(bend, 1), tangentAt(after, 0)) < SAME_DIRECTION;
  if (!smooth) return null;
  return { at: addScaled(segStart(bend), tangentAt(bend, 0), bend.r * Math.tan(Math.abs(bend.sweep) / 2)), radius: bend.r };
}

/** Turns curves laid end to end into nodes. Null when nothing is left to draw. */
export function shapeOf(contour: Contour): PathShape | null {
  let segs = tidySegments(contour.segs);
  if (segs.length === 0) return null;
  const closed = contour.closed || (segs.length > 1 && dist(segStart(segs[0]), segEnd(segs[segs.length - 1])) < 0.05);
  // A lap should not begin in the middle of a bend, or that bend could not become a corner.
  if (closed && segs.length > 2 && segs[0].kind !== 'line') {
    const first = segs.findIndex((s) => s.kind === 'line');
    if (first > 0) segs = [...segs.slice(first), ...segs.slice(0, first)];
  }
  if (closed && segs.length > 2) {
    const joined = merge(segs[segs.length - 1], segs[0]);
    if (joined) segs = [joined, ...segs.slice(1, -1)];
  }

  const n = segs.length;
  const corners = segs.map((s, i) => (!closed && (i === 0 || i === n - 1) ? null : cornerOf(segs[(i - 1 + n) % n], s, segs[(i + 1) % n])));
  const nodes: PathNode[] = [];
  const add = (node: Omit<PathNode, 'id'>) => nodes.push(makeNode({
    id: `n${nodes.length}`, ...tidyVec(node), bulge: node.bulge,
    in: node.in && tidyVec(node.in), out: node.out && tidyVec(node.out), radius: node.radius && tidy(node.radius),
  }));
  segs.forEach((seg, i) => {
    const corner = corners[i];
    if (corner) {
      add({ ...corner.at, radius: corner.radius });
      return;
    }
    const before = i > 0 || closed ? segs[(i - 1 + n) % n] : null;
    // A line that follows a rounded corner starts at that corner.
    if (before && corners[(i - 1 + n) % n]) return;
    const p = segStart(seg);
    const into = before?.kind === 'cubic' ? sub(before.c2, before.b) : undefined;
    if (seg.kind === 'arc' && Math.abs(seg.sweep) > Math.PI * 1.01) {
      // More than half a circle is hard to handle with one bulge, so give it a node half way.
      const half: ArcSeg = { ...seg, sweep: seg.sweep / 2 };
      add({ ...p, in: into, bulge: bulgeOf(half) });
      add({ ...segEnd(half), bulge: bulgeOf(half) });
      return;
    }
    add({ ...p, in: into, out: seg.kind === 'cubic' ? sub(seg.c1, seg.a) : undefined, bulge: seg.kind === 'arc' ? bulgeOf(seg) : undefined });
  });
  const last = segs[n - 1];
  if (!closed) add({ ...segEnd(last), in: last.kind === 'cubic' ? sub(last.c2, last.b) : undefined });
  if (nodes.length < 2 || (closed && nodes.length < 3 && nodes.every((p) => !p.bulge && !p.out))) return null;
  return { nodes, closed };
}

export interface Imported {
  readonly elements: readonly TrackElement[];
  /** The width most of the line has. */
  readonly lineWidthMm: number | null;
  readonly notes: readonly string[];
}

const things = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Makes elements from a drawing. `fit` places the drawing on the board; `board` is the board's colour. */
export function toElements(drawing: Drawing, fit: Affine, board = '#ffffff'): Imported {
  const k = scaleOf(fit);
  const elements: TrackElement[] = [];
  const notes = [...drawing.notes];
  const widths = new Map<number, number>();
  const isLight = (color: string) => Math.abs(luminance(color) - luminance(board)) < 0.2;
  let light = 0;
  let areas = 0;

  for (const s of drawing.shapes) {
    const contours = s.contours.map((c) => mapContour(c, fit));
    const dark = s.fill !== undefined && !isLight(s.fill);
    if (s.stroke && !dark) {
      if (isLight(s.stroke.color)) {
        light++;
        continue;
      }
      const widthMm = Math.round(s.stroke.widthMm * k * 100) / 100;
      for (const c of contours) {
        const shape = shapeOf(c);
        if (!shape) continue;
        widths.set(widthMm, (widths.get(widthMm) ?? 0) + c.segs.reduce((sum, x) => sum + segLength(x), 0));
        elements.push({
          id: newId('e'), type: 'path', layerId: LAYER.track, shape, widthMm: Math.max(0.5, widthMm), cap: s.stroke.cap, join: s.stroke.join,
          ...(s.stroke.dash ? { dash: { onMm: Math.max(0.5, tidy(s.stroke.dash.onMm * k)), offMm: Math.max(0.5, tidy(s.stroke.dash.offMm * k)) } } : {}),
        });
      }
      continue;
    }
    if (!dark || !s.fill) continue;
    // Areas inside areas are holes, so they alternate between the colour and the board.
    const outlines = contours.map((c) => ({ shape: shapeOf({ ...c, closed: true }), points: flattenSegments(c.segs, 0.5) }));
    const depth = outlines.map((a, i) => outlines.filter((b, j) => i !== j && b.points.length > 2 && insideOutline(b.points, a.points[0])).length);
    outlines.map((o, i) => ({ ...o, depth: depth[i] })).sort((a, b) => a.depth - b.depth).forEach(({ shape, depth: d }) => {
      if (!shape) return;
      areas++;
      const fill = d % 2 === 1 ? 'board' : luminance(s.fill!) < 0.03 ? 'line' : s.fill!;
      elements.push({ id: newId('e'), type: 'zone', layerId: LAYER.track, outline: shape, fill, flipsLine: false });
    });
  }

  for (const m of drawing.markers) {
    const p = mapContour({ closed: false, segs: [line(m.at, { x: m.at.x + 1, y: m.at.y })] }, fit).segs[0];
    const { x, y } = segStart(p);
    const rotation = toDeg(angleOf(sub(segEnd(p), segStart(p)))) + m.rotation;
    elements.push({
      id: newId('e'), type: 'marker', layerId: LAYER.markings, kind: m.kind, place: { on: 'board', x: tidy(x), y: tidy(y), rotation: tidy(rotation) }, look: 'box',
      alongMm: tidy(m.alongMm * k), acrossMm: tidy(m.acrossMm * k), offsetMm: 0, color: 'line',
    });
  }

  if (light > 0) notes.push(`${things(light, 'light line was', 'light lines were')} left out. Where a line turns light on a dark area, select the area and switch on "Turns the line light".`);
  if (areas > 0) notes.push(`${things(areas, 'filled shape', 'filled shapes')} came in as areas. A route can only follow lines, so keep lines as strokes when you export from a drawing program.`);
  const lineWidthMm = [...widths].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { elements, lineWidthMm, notes };
}
