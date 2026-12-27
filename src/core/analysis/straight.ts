/** How far the track runs dead straight from a place, in either direction. */
import { pointAtS } from '../geometry/path';
import { tangentAt } from '../geometry/segment';
import { CORNER_DEG, EPSILON_MM } from '../geometry/tolerance';
import { type Vec, clamp, dot, toRad } from '../geometry/vec';
import { type TrackPath, trackPaths } from '../document/paths';
import type { TrackDocument } from '../document/types';
import { buildGraph } from '../topology/graph';

const AIM = Math.cos(toRad(CORNER_DEG));

/**
 * Straight distance along one line, and whether it ran out of line while still straight.
 *
 * At a corner, the piece that lies ahead decides, so a place exactly on a corner has one answer
 * forwards and another backwards.
 */
function along(path: TrackPath, s: number, forward: boolean): { length: number; reachedEnd: boolean } {
  const { pieces, length: total, closed } = path.path;
  const n = pieces.length;
  if (n === 0) return { length: 0, reachedEnd: true };
  const at = closed ? ((s % total) + total) % total : clamp(s, 0, total);
  const ahead = forward ? pieces.findIndex((p) => p.s1 > at + EPSILON_MM) : pieces.findLastIndex((p) => p.s0 < at - EPSILON_MM);
  if (ahead < 0 && !closed) return { length: 0, reachedEnd: true };

  let i = ahead >= 0 ? ahead : forward ? 0 : n - 1;
  let length = 0;
  let heading: Vec | null = null;
  for (let step = 0; step <= n; step++) {
    const piece = pieces[i];
    if (piece.seg.kind !== 'line') return { length, reachedEnd: false };
    const t = tangentAt(piece.seg, 0);
    heading ??= t;
    if (dot(t, heading) < AIM) return { length, reachedEnd: false };
    length += step > 0 || ahead < 0 ? piece.s1 - piece.s0 : forward ? piece.s1 - at : at - piece.s0;
    i += forward ? 1 : -1;
    if (i < 0 || i >= n) {
      if (!closed) return { length, reachedEnd: true };
      i = (i + n) % n;
    }
  }
  return { length: Math.min(length, total), reachedEnd: false };
}

/**
 * Straight run from a place on a line. When the line ends in a plain joint with another line that
 * goes on in the same direction, the run goes on too.
 */
export function straightRun(doc: TrackDocument, path: TrackPath, s: number, forward: boolean): number {
  const graph = buildGraph(doc);
  const paths = trackPaths(doc);
  let total = 0;
  let current = path;
  let at = s;
  let ahead = forward;
  for (let guard = 0; guard < 20; guard++) {
    const run = along(current, at, ahead);
    total += run.length;
    if (!run.reachedEnd) return total;
    const end = ahead ? current.path.length : 0;
    const edge = graph.edges.find((e) => e.pathId === current.id && Math.abs((ahead ? e.s1 : e.s0) - end) < 1);
    const node = edge && graph.nodes[ahead ? edge.to : edge.from];
    if (!edge || node?.kind !== 'joint') return total;
    const next = node.arms.find((a) => a.edge !== edge.index);
    const nextEdge = next && graph.edges[next.edge];
    const nextPath = nextEdge && paths.find((p) => p.id === nextEdge.pathId);
    if (!next || !nextEdge || !nextPath) return total;
    const tangent = pointAtS(current.path, end).tangent;
    const heading = ahead ? tangent : { x: -tangent.x, y: -tangent.y };
    if (dot(heading, next.heading) < AIM) return total;
    current = nextPath;
    ahead = next.forward;
    at = ahead ? nextEdge.s0 : nextEdge.s1;
  }
  return total;
}
