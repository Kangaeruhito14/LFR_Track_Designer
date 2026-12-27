/**
 * How close neighbouring lines come to each other.
 *
 * "Neighbouring" means running side by side: the shortest link between them meets both at a right
 * angle. That leaves out the two sides of a corner and lines that simply cross. The surroundings of
 * a junction are left out as well, because branches have to start from the same place.
 */
import * as B from '../geometry/bounds';
import { pointAtS } from '../geometry/path';
import { CLEARANCE_STEP_MM } from '../geometry/tolerance';
import { type Vec, clamp, cross, dist, dot, sub } from '../geometry/vec';
import { type TrackPath, trackPaths } from '../document/paths';
import type { TrackDocument } from '../document/types';
import { inkOf } from '../scene/ink';
import { lineShapes } from '../scene/lines';
import { inkBoxes } from '../scene/stroke';
import { type TrackGraph, buildGraph } from '../topology/graph';

export interface Approach {
  readonly a: { readonly pathId: string; readonly elementId: string; readonly s: number; readonly point: Vec };
  readonly b: { readonly pathId: string; readonly elementId: string; readonly s: number; readonly point: Vec };
  /** Middle of one line to the middle of the other. */
  readonly centreMm: number;
  /** White space between the two lines. */
  readonly spaceMm: number;
}

interface Sample {
  readonly path: number;
  readonly s: number;
  readonly p: Vec;
  readonly t: Vec;
  /** Half the width of the line here. */
  readonly half: number;
}

/** Measurements are refined to this, mm. */
export const CLEARANCE_ERROR_MM = 0.05;

/** Lines further apart than this are never neighbours, mm. */
export const MAX_REACH_MM = 1000;

/** Pairs of samples to compare at most. Beyond it, samples are taken further apart. */
const MAX_PAIRS = 30_000_000;
const MAX_SAMPLES = 120_000;

function samplesOf(doc: TrackDocument, paths: readonly TrackPath[], stepMm: number): Sample[] {
  return paths.flatMap((path, index) => {
    const { length, closed } = path.path;
    const n = Math.max(2, Math.ceil(length / stepMm));
    const wide = inkOf(doc, path).filter((ink) => ink.widthMm > 0 && ink.widthMm !== path.widthMm);
    return Array.from({ length: closed ? n : n + 1 }, (_, i): Sample => {
      const s = (length * i) / n;
      const at = pointAtS(path.path, s);
      return { path: index, s, p: at.point, t: at.tangent, half: (wide.find((ink) => s >= ink.s0 && s <= ink.s1)?.widthMm ?? path.widthMm) / 2 };
    });
  });
}

/** Where each junction and each bridged crossing sits on each line, for leaving out its surroundings. */
function junctionStops(graph: TrackGraph, paths: readonly TrackPath[]): Map<number, { s: number; node: number }[]> {
  const stops = new Map<number, { s: number; node: number }[]>();
  const order = new Map(paths.map((p, i) => [p.id, i]));
  const stop = (pathId: string, s: number, node: number) => {
    const i = order.get(pathId);
    if (i !== undefined) stops.set(i, [...(stops.get(i) ?? []), { s, node }]);
  };
  for (const e of graph.edges) {
    stop(e.pathId, e.s0, e.from);
    stop(e.pathId, e.s1, e.to);
  }
  // The graph does not know these: under a bridge, the lines do not meet.
  graph.contacts.bridged.forEach((b, i) => {
    stop(b.over.pathId, b.over.s, -1 - i);
    stop(b.under.pathId, b.under.s, -1 - i);
  });
  return stops;
}

const apartOn = (path: TrackPath, a: number, b: number): number => {
  const d = Math.abs(a - b);
  return path.path.closed ? Math.min(d % path.path.length, path.path.length - (d % path.path.length)) : d;
};

type Cells = Map<string, number[]>;
const cellKey = (p: Vec, cell: number, dx = 0, dy = 0) => `${Math.floor(p.x / cell) + dx},${Math.floor(p.y / cell) + dy}`;

/** Points along all lines, sorted into cells, as close together as the amount of work allows. */
function sampleLines(doc: TrackDocument, paths: readonly TrackPath[], cell: number): { samples: Sample[]; grid: Cells; step: number } {
  const total = paths.reduce((sum, p) => sum + p.path.length, 0);
  for (let step = Math.max(CLEARANCE_STEP_MM, total / MAX_SAMPLES); ; step *= 1.6) {
    const samples = samplesOf(doc, paths, step);
    const grid: Cells = new Map();
    samples.forEach((s, i) => {
      const k = cellKey(s.p, cell);
      const list = grid.get(k);
      if (list) list.push(i);
      else grid.set(k, [i]);
    });
    let pairs = 0;
    for (const list of grid.values()) pairs += 4.5 * list.length ** 2;
    if (pairs <= MAX_PAIRS || step > MAX_REACH_MM) return { samples, grid, step };
  }
}

/**
 * All places where lines run side by side closer than `reachMm`, middle to middle, closest first.
 * Each pair of neighbours is named once, at the place where their middles are closest, or with
 * `by: 'space'` where there is the least white between them. The two differ when a line changes its width.
 */
export function closeApproaches(doc: TrackDocument, reach: number, by: 'middle' | 'space' = 'middle'): Approach[] {
  const reachMm = Math.min(reach, MAX_REACH_MM);
  const paths = trackPaths(doc).filter((p) => p.path.length > 0);
  const cell = Math.max(reachMm, 1);
  const { samples, grid, step } = sampleLines(doc, paths, cell);
  const stops = junctionStops(buildGraph(doc), paths);
  const zone = 1.5 * reachMm;
  const slack = step / 2;

  const nearSameJunction = (a: Sample, b: Sample): boolean => {
    const sa = stops.get(a.path);
    const sb = stops.get(b.path);
    if (!sa || !sb) return false;
    return sa.some((x) => apartOn(paths[a.path], x.s, a.s) <= zone && sb.some((y) => y.node === x.node && apartOn(paths[b.path], y.s, b.s) <= zone));
  };

  // For every sample, the closest partner on its left and on its right.
  interface Pair { i: number; j: number; near: number }
  const best: (Pair | null)[][] = [[], []];
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    best[0].push(null);
    best[1].push(null);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of grid.get(cellKey(a.p, cell, dx, dy)) ?? []) {
          if (j <= i) continue;
          const b = samples[j];
          const link = sub(b.p, a.p);
          const d = Math.hypot(link.x, link.y);
          if (d >= reachMm || d < 1e-9) continue;
          const side = cross(a.t, link) < 0 ? 0 : 1;
          const near = by === 'space' ? d - a.half - b.half : d;
          const known = best[side][i];
          if (known && known.near <= near) continue;
          const loose = Math.max(0.1 * d, slack);
          if (Math.abs(dot(link, a.t)) > loose || Math.abs(dot(link, b.t)) > loose) continue;
          if (a.path === b.path && apartOn(paths[a.path], a.s, b.s) < 1.3 * d + 2 * paths[a.path].widthMm) continue;
          if (nearSameJunction(a, b)) continue;
          best[side][i] = { i, j, near };
        }
      }
    }
  }

  // Neighbouring samples with neighbouring partners describe the same place. Keep its closest pair.
  const found: Approach[] = [];
  for (const row of best) {
    let run: Pair | null = null;
    let last: Pair | null = null;
    const close = () => {
      if (run) found.push(refine(paths, samples[run.i], samples[run.j], step));
      run = null;
    };
    for (const pair of row) {
      const continues = pair && last && pair.i === last.i + 1 && samples[pair.i].path === samples[last.i].path
        && samples[pair.j].path === samples[last.j].path && Math.abs(pair.j - last.j) <= 6;
      if (!continues) close();
      if (pair && (!run || pair.near < (run as Pair).near - 1e-6)) run = pair;
      last = pair;
    }
    close();
  }
  return found.sort((x, y) => (by === 'space' ? x.spaceMm - y.spaceMm : x.centreMm - y.centreMm));
}

/** Slides both ends along their lines until the link is as short as it gets. */
function refine(paths: readonly TrackPath[], a: Sample, b: Sample, step: number): Approach {
  const A = paths[a.path];
  const B = paths[b.path];
  let sa = a.s;
  let sb = b.s;
  const limit = (path: TrackPath, s: number, from: number) => {
    const near = clamp(s, from - step, from + step);
    return path.path.closed ? near : clamp(near, 0, path.path.length);
  };
  let pa = pointAtS(A.path, sa);
  let pb = pointAtS(B.path, sb);
  let d = dist(pa.point, pb.point);
  for (let k = 0; k < 12; k++) {
    const link = sub(pb.point, pa.point);
    const na = limit(A, sa + dot(link, pa.tangent) * 0.5, a.s);
    const nb = limit(B, sb - dot(link, pb.tangent) * 0.5, b.s);
    const qa = pointAtS(A.path, na);
    const qb = pointAtS(B.path, nb);
    const next = dist(qa.point, qb.point);
    if (next > d - 1e-6) break;
    [sa, sb, pa, pb, d] = [na, nb, qa, qb, next];
  }
  return {
    a: { pathId: A.id, elementId: A.elementId, s: sa, point: pa.point },
    b: { pathId: B.id, elementId: B.elementId, s: sb, point: pb.point },
    centreMm: d,
    spaceMm: d - a.half - b.half,
  };
}

export interface EdgeGap {
  readonly pathId: string;
  readonly elementId: string;
  /** Middle of the line to the edge of the board. Negative when it is outside. */
  readonly centreMm: number;
  readonly centrePoint: Vec;
  /** The same for the ink, with the tips of its corners and wide stretches. */
  readonly spaceMm: number;
  readonly point: Vec;
}

/** The place where each line comes closest to the edge of the board. */
export function edgeGaps(doc: TrackDocument): EdgeGap[] {
  const { widthMm: w, heightMm: h } = doc.board;
  const room = (b: B.Bounds) => Math.min(b.minX, b.minY, w - b.maxX, h - b.maxY);
  const closest = (points: readonly Vec[]) => points.reduce((a, p) => (Math.min(p.x, p.y, w - p.x, h - p.y) < Math.min(a.x, a.y, w - a.x, h - a.y) ? p : a));
  return trackPaths(doc)
    .filter((p) => p.path.length > 0)
    .map((p) => {
      let tightest: { room: number; points: readonly Vec[] } | null = null;
      for (const shape of lineShapes(doc, p, doc.line.color)) {
        for (const { box, points } of inkBoxes(shape)) {
          if (!tightest || room(box) < tightest.room) tightest = { room: room(box), points };
        }
      }
      const centreMm = room(p.path.bounds);
      return {
        pathId: p.id, elementId: p.elementId, centreMm, centrePoint: closest(p.poly.points),
        // A line that is one long gap has no ink. Then its width decides.
        spaceMm: tightest?.room ?? centreMm - p.widthMm / 2, point: closest(tightest?.points ?? p.poly.points),
      };
    })
    .sort((x, y) => x.spaceMm - y.spaceMm);
}
