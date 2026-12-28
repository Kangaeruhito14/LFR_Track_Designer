/**
 * Where a dragged point or piece should land.
 *
 * Open ends come first, because joining lines is what matters most on a track. Then other points,
 * the middle of a line, alignment with things already drawn, and last the grid.
 */
import type { IdSet } from '../document/edit';
import { isVisible, pathsOf, poseOf, type TrackPath } from '../document/paths';
import type { Id, TrackDocument, TrackElement } from '../document/types';
import * as B from '../geometry/bounds';
import { nearestOnPath } from '../geometry/path';
import { type Vec, addScaled, dist, dot, fromAngle, sub, toRad } from '../geometry/vec';
import { type FreeEnd, freeEnds } from './ends';

export interface SnapSettings {
  /** Distance between grid lines. 0 switches the grid off. */
  readonly gridMm: number;
  /** Snap to ends, points, lines and alignment. */
  readonly things: boolean;
}

/** A coordinate something else already has, and the point it comes from. */
interface Axis {
  readonly at: number;
  readonly from: Vec;
}

export interface SnapTargets {
  readonly ends: readonly FreeEnd[];
  readonly points: readonly Vec[];
  readonly xs: readonly Axis[];
  readonly ys: readonly Axis[];
  readonly paths: readonly TrackPath[];
  readonly gridMm: number;
}

/** A line to show while something is aligned with something else. */
export interface AlignGuide {
  readonly axis: 'x' | 'y';
  readonly at: number;
  readonly from: Vec;
}

export type SnapKind = 'end' | 'point' | 'line' | 'align' | 'grid' | 'free';

export interface Snap {
  readonly point: Vec;
  readonly kind: SnapKind;
  /** The open end it landed on. */
  readonly end?: FreeEnd;
  /** The line it landed on. */
  readonly on?: { readonly pathId: Id; readonly s: number };
  readonly guides: readonly AlignGuide[];
}

const NOTHING: SnapTargets = { ends: [], points: [], xs: [], ys: [], paths: [], gridMm: 0 };

/** Collected once when a drag begins. `without` are the elements being dragged. */
export function snapTargets(doc: TrackDocument, settings: SnapSettings, without: IdSet = new Set(), extra: readonly Vec[] = []): SnapTargets {
  if (!settings.things) return { ...NOTHING, gridMm: settings.gridMm };
  const points: Vec[] = [...extra];
  const paths: TrackPath[] = [];
  const { widthMm: w, heightMm: h } = doc.board;
  for (const e of doc.elements) {
    if (without.has(e.id) || !isVisible(doc, e)) continue;
    if (e.type === 'path') points.push(...e.shape.nodes);
    if (e.type === 'zone') points.push(...e.outline.nodes);
    if (e.type === 'path' || e.type === 'component') paths.push(...pathsOf(e, doc.line.widthMm));
    if (e.type === 'marker' || e.type === 'prop') {
      const pose = poseOf(doc, e);
      if (pose) points.push(pose.point);
    }
  }
  const ends = freeEnds(doc, without);
  const board: Vec[] = [{ x: 0, y: 0 }, { x: w, y: h }, { x: w / 2, y: h / 2 }];
  const aligned = [...points, ...ends.map((e) => e.point), ...board];
  return {
    ends, points, paths, gridMm: settings.gridMm,
    xs: [...aligned.map((p) => ({ at: p.x, from: p })), ...doc.guides.filter((g) => g.axis === 'x').map((g) => ({ at: g.at, from: { x: g.at, y: 0 } }))],
    ys: [...aligned.map((p) => ({ at: p.y, from: p })), ...doc.guides.filter((g) => g.axis === 'y').map((g) => ({ at: g.at, from: { x: 0, y: g.at } }))],
  };
}

export const toGrid = (v: number, gridMm: number): number => (gridMm > 0 ? Math.round(v / gridMm) * gridMm : v);

function nearestAxis(axes: readonly Axis[], v: number, tolerance: number): Axis | null {
  let best: Axis | null = null;
  for (const a of axes) if (Math.abs(a.at - v) <= tolerance && (!best || Math.abs(a.at - v) < Math.abs(best.at - v))) best = a;
  return best;
}

export function snapPoint(p: Vec, targets: SnapTargets, toleranceMm: number, options: { lines?: boolean } = {}): Snap {
  let end: FreeEnd | null = null;
  for (const e of targets.ends) if (dist(e.point, p) <= toleranceMm && (!end || dist(e.point, p) < dist(end.point, p))) end = e;
  if (end) return { point: end.point, kind: 'end', end, guides: [] };

  let near: Vec | null = null;
  for (const q of targets.points) if (dist(q, p) <= toleranceMm && (!near || dist(q, p) < dist(near, p))) near = q;
  if (near) return { point: { x: near.x, y: near.y }, kind: 'point', guides: [] };

  if (options.lines !== false) {
    let on: { point: Vec; pathId: Id; s: number; distance: number } | null = null;
    for (const path of targets.paths) {
      if (!B.contains(B.expand(path.path.bounds, toleranceMm), p)) continue;
      const q = nearestOnPath(path.path, p);
      if (q && q.distance <= toleranceMm && (!on || q.distance < on.distance)) on = { point: q.point, pathId: path.id, s: q.s, distance: q.distance };
    }
    if (on) return { point: on.point, kind: 'line', on: { pathId: on.pathId, s: on.s }, guides: [] };
  }

  const x = nearestAxis(targets.xs, p.x, toleranceMm);
  const y = nearestAxis(targets.ys, p.y, toleranceMm);
  const guides: AlignGuide[] = [];
  if (x) guides.push({ axis: 'x', at: x.at, from: x.from });
  if (y) guides.push({ axis: 'y', at: y.at, from: y.from });
  return {
    point: { x: x?.at ?? toGrid(p.x, targets.gridMm), y: y?.at ?? toGrid(p.y, targets.gridMm) },
    kind: guides.length > 0 ? 'align' : targets.gridMm > 0 ? 'grid' : 'free', guides,
  };
}

/** Keeps a point on the nearest of the directions 0, `stepDeg`, 2 · `stepDeg`, … from another point. */
export function snapDirection(from: Vec, p: Vec, targets: SnapTargets, toleranceMm: number, stepDeg = 15): Snap {
  const v = sub(p, from);
  const step = toRad(stepDeg);
  const direction = fromAngle(Math.round(Math.atan2(v.y, v.x) / step) * step);
  const at = (l: number) => addScaled(from, direction, l);
  const length = Math.max(0, dot(v, direction));
  // Where the direction runs through something's column or row, stop there.
  const stops: { l: number; guide: AlignGuide }[] = [];
  if (Math.abs(direction.x) > 1e-6) for (const a of targets.xs) stops.push({ l: (a.at - from.x) / direction.x, guide: { axis: 'x', at: a.at, from: a.from } });
  if (Math.abs(direction.y) > 1e-6) for (const a of targets.ys) stops.push({ l: (a.at - from.y) / direction.y, guide: { axis: 'y', at: a.at, from: a.from } });
  const stop = stops.filter((s) => s.l > 1e-6 && Math.abs(s.l - length) <= toleranceMm).sort((a, b) => Math.abs(a.l - length) - Math.abs(b.l - length))[0];
  if (stop) return { point: at(stop.l), kind: 'align', guides: [stop.guide] };
  return { point: at(toGrid(length, targets.gridMm)), kind: targets.gridMm > 0 ? 'grid' : 'free', guides: [] };
}

export interface MovingThing {
  readonly box: B.Bounds;
  readonly ends: readonly FreeEnd[];
  /** The point that is kept on the grid. */
  readonly anchor: Vec;
}

/** The point of a thing that a person expects on the grid. */
export function anchorPoint(e: TrackElement | undefined, box: B.Bounds): Vec {
  if (e?.type === 'component' || e?.type === 'text') return { x: e.x, y: e.y };
  if (e?.type === 'path') return e.shape.nodes[0];
  if (e?.type === 'zone') return e.outline.nodes[0];
  return { x: box.minX, y: box.minY };
}

/** Corrects the movement of a dragged selection. */
export function snapMove(
  moving: MovingThing, by: Vec, targets: SnapTargets, toleranceMm: number,
): { by: Vec; kind: SnapKind; end?: FreeEnd; guides: readonly AlignGuide[] } {
  let best: { d: number; by: Vec; end: FreeEnd } | null = null;
  for (const a of moving.ends) {
    for (const b of targets.ends) {
      const rest = sub(b.point, addScaled(a.point, by, 1));
      const d = Math.hypot(rest.x, rest.y);
      if (d <= toleranceMm && (!best || d < best.d)) best = { d, by: { x: by.x + rest.x, y: by.y + rest.y }, end: b };
    }
  }
  if (best) return { by: best.by, kind: 'end', end: best.end, guides: [] };

  const align = (axes: readonly Axis[], own: readonly number[], shift: number): { shift: number; axis: Axis } | null => {
    let found: { shift: number; axis: Axis } | null = null;
    for (const v of own) {
      const a = nearestAxis(axes, v + shift, toleranceMm);
      if (a && (!found || Math.abs(a.at - v - shift) < Math.abs(found.shift - shift))) found = { shift: a.at - v, axis: a };
    }
    return found;
  };
  const c = B.center(moving.box);
  const x = align(targets.xs, [moving.anchor.x, moving.box.minX, c.x, moving.box.maxX], by.x);
  const y = align(targets.ys, [moving.anchor.y, moving.box.minY, c.y, moving.box.maxY], by.y);
  const guides: AlignGuide[] = [];
  if (x) guides.push({ axis: 'x', at: x.axis.at, from: x.axis.from });
  if (y) guides.push({ axis: 'y', at: y.axis.at, from: y.axis.from });
  return {
    by: {
      x: x?.shift ?? toGrid(moving.anchor.x + by.x, targets.gridMm) - moving.anchor.x,
      y: y?.shift ?? toGrid(moving.anchor.y + by.y, targets.gridMm) - moving.anchor.y,
    },
    kind: guides.length > 0 ? 'align' : targets.gridMm > 0 ? 'grid' : 'free', guides,
  };
}
