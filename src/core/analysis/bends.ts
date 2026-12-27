/** Every bend and corner of the track, with its exact radius. */
import { pointAtS } from '../geometry/path';
import { lengthTo, tightest } from '../geometry/segment';
import { CORNER_DEG } from '../geometry/tolerance';
import { type Vec, toDeg } from '../geometry/vec';
import { trackPaths } from '../document/paths';
import type { TrackDocument } from '../document/types';

export interface BendInfo {
  readonly pathId: string;
  readonly elementId: string;
  readonly s: number;
  readonly point: Vec;
  /** 0 for a sharp corner. For a free curve, the tightest place on it. */
  readonly radiusMm: number;
  /** Change of direction, degrees, positive right. */
  readonly turnDeg: number;
  readonly kind: 'arc' | 'curve' | 'corner';
}

/** Radii above this are straight lines for every practical purpose, mm. */
const FLAT = 100_000;

const cache = new WeakMap<TrackDocument, BendInfo[]>();

export function findBends(doc: TrackDocument): BendInfo[] {
  let bends = cache.get(doc);
  if (bends) return bends;
  bends = [];
  for (const p of trackPaths(doc)) {
    const base = { pathId: p.id, elementId: p.elementId };
    for (const piece of p.path.pieces) {
      if (piece.seg.kind === 'line') continue;
      const middle = (piece.s0 + piece.s1) / 2;
      if (piece.seg.kind === 'arc') {
        if (piece.seg.r < FLAT) {
          bends.push({ ...base, kind: 'arc', s: middle, point: pointAtS(p.path, middle).point, radiusMm: piece.seg.r, turnDeg: toDeg(piece.seg.sweep) });
        }
        continue;
      }
      const tight = tightest(piece.seg);
      if (tight.radius < FLAT) {
        const s = piece.s0 + lengthTo(piece.seg, tight.t);
        bends.push({ ...base, kind: 'curve', s, point: pointAtS(p.path, s).point, radiusMm: tight.radius, turnDeg: 0 });
      }
    }
    for (const c of p.path.corners) {
      if (c.radius === 0 && Math.abs(toDeg(c.turn)) > CORNER_DEG) {
        bends.push({ ...base, kind: 'corner', s: c.s, point: c.point, radiusMm: 0, turnDeg: toDeg(c.turn) });
      }
    }
  }
  cache.set(doc, bends);
  return bends;
}
