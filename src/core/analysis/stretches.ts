/**
 * A line cut into stretches that keep one bend: a straight, one arc, or a free curve.
 *
 * Where one stretch ends and the next begins, the bend changes. Robotrace wants those places far
 * apart and marked beside the line.
 */
import type { TrackPath } from '../document/paths';
import { pointAtS } from '../geometry/path';
import type { Segment } from '../geometry/segment';

export interface Stretch {
  readonly kind: 'line' | 'arc' | 'free';
  /** On a closed line, the first stretch can begin before 0. */
  readonly s0: number;
  readonly s1: number;
  /** The segments it is made of, one after the other. More than one only for straights and arcs. */
  readonly segs: readonly Segment[];
}

const cache = new WeakMap<TrackPath, Stretch[]>();

export function stretchesOf(line: TrackPath): Stretch[] {
  let known = cache.get(line);
  if (known) return known;
  const runs: { key: string; kind: Stretch['kind']; s0: number; s1: number; segs: Segment[] }[] = [];
  for (const { seg, s0, s1 } of line.path.pieces) {
    const kind = seg.kind === 'cubic' ? 'free' : seg.kind;
    const t = pointAtS(line.path, s0 + 1e-3).tangent;
    const key = seg.kind === 'arc' ? `arc ${seg.c.x.toFixed(1)} ${seg.c.y.toFixed(1)} ${seg.r.toFixed(1)} ${Math.sign(seg.sweep)}`
      : seg.kind === 'line' ? `line ${t.x.toFixed(4)} ${t.y.toFixed(4)}` : `free ${s0}`;
    const last = runs[runs.length - 1];
    if (last?.key === key) {
      last.s1 = s1;
      last.segs.push(seg);
    } else runs.push({ key, kind, s0, s1, segs: [seg] });
  }
  if (line.path.closed && runs.length > 1 && runs[0].key === runs[runs.length - 1].key) {
    const tail = runs.pop()!;
    runs[0].s0 -= tail.s1 - tail.s0;
    runs[0].segs.unshift(...tail.segs);
  }
  known = runs.map(({ kind, s0, s1, segs }) => ({ kind, s0, s1, segs }));
  cache.set(line, known);
  return known;
}

/** Positions along a line where the bend changes. */
export function bendChanges(line: TrackPath): number[] {
  const runs = stretchesOf(line);
  if (runs.length < 2) return [];
  const { closed, length } = line.path;
  return (closed ? runs : runs.slice(1)).map((r) => (closed ? (r.s0 + length) % length : r.s0));
}
