/** The open ends of lines: where the next piece of track can be attached. */
import { portsOf } from '../components/place';
import type { End } from '../geometry/shape';
import { nearestOnPath } from '../geometry/path';
import * as B from '../geometry/bounds';
import { type Similarity, applySimilarity, moveBy, turnAbout } from '../geometry/transform';
import { JOIN_MM } from '../geometry/tolerance';
import { type Vec, dist, scale, sub, toDeg, turnBetween } from '../geometry/vec';
import type { IdSet } from '../document/edit';
import { type TrackPath, isVisible, pathsOf } from '../document/paths';
import type { Id, TrackDocument, TrackElement } from '../document/types';

export interface FreeEnd {
  readonly elementId: Id;
  readonly pathId: Id;
  readonly end: End;
  readonly point: Vec;
  /** Away from the line, the way the next piece should leave. */
  readonly heading: Vec;
  readonly widthMm: number;
}

const cache = new WeakMap<readonly TrackPath[], FreeEnd[]>();

/** The ends of one element that its own lines do not already use. */
export function endsOf(doc: TrackDocument, element: TrackElement): readonly FreeEnd[] {
  if (element.type !== 'path' && element.type !== 'component') return [];
  const paths = pathsOf(element, doc.line.widthMm);
  let ends = cache.get(paths);
  if (!ends) {
    ends = portsOf(paths.map((p) => p.shape)).map((port) => ({
      elementId: element.id, pathId: paths[port.line].id, end: port.end, point: port.point, heading: port.heading, widthMm: paths[port.line].widthMm,
    }));
    cache.set(paths, ends);
  }
  return ends;
}

/** Every end on the board that touches nothing. `without` leaves out elements that are being moved. */
export function freeEnds(doc: TrackDocument, without: IdSet = new Set()): FreeEnd[] {
  const lines = doc.elements.filter((e) => !without.has(e.id) && isVisible(doc, e) && (e.type === 'path' || e.type === 'component'));
  const all = lines.flatMap((e) => endsOf(doc, e));
  const paths = lines.flatMap((e) => (e.type === 'path' || e.type === 'component' ? pathsOf(e, doc.line.widthMm) : []));
  return all.filter((end) => !paths.some((p) => {
    if (p.elementId === end.elementId || !B.contains(B.expand(p.path.bounds, JOIN_MM), end.point)) return false;
    const near = nearestOnPath(p.path, end.point);
    return near !== null && near.distance < JOIN_MM;
  }));
}

export interface Fit {
  /** Moves (and turns, if allowed) the piece so that the two ends meet. */
  readonly move: Similarity;
  readonly moving: Pick<FreeEnd, 'point' | 'heading'>;
  readonly fixed: FreeEnd;
}

/**
 * Clicks a piece onto the nearest open end, like toy train track. With `turn`, the piece is turned
 * so that the line runs on without a corner.
 */
export function fitEnds(
  moving: readonly Pick<FreeEnd, 'point' | 'heading'>[], fixed: readonly FreeEnd[], toleranceMm: number, turn: boolean,
): Fit | null {
  let best: { a: Pick<FreeEnd, 'point' | 'heading'>; b: FreeEnd; d: number } | null = null;
  for (const a of moving) {
    for (const b of fixed) {
      const d = dist(a.point, b.point);
      if (d <= toleranceMm && (!best || d < best.d)) best = { a, b, d };
    }
  }
  if (!best) return null;
  const { a, b } = best;
  const angle = turn ? toDeg(turnBetween(a.heading, scale(b.heading, -1))) : 0;
  const spin = turnAbout(a.point, angle);
  const by = sub(b.point, applySimilarity(spin, a.point));
  const shift = moveBy(by.x, by.y);
  return { move: { ...spin, dx: spin.dx + shift.dx, dy: spin.dy + shift.dy }, moving: a, fixed: b };
}
