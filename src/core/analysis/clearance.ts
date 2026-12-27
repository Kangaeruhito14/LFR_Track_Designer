/**
 * How close neighbouring lines come to each other.
 *
 * "Neighbouring" means running side by side: the shortest link between them meets both at a right
 * angle. That leaves out the two sides of a corner and lines that simply cross. The surroundings of
 * a junction are left out as well, because branches have to start from the same place.
 */
import { pointAtS } from '../geometry/path';
import { CLEARANCE_STEP_MM } from '../geometry/tolerance';
import { type Vec, clamp, cross, dist, dot, sub } from '../geometry/vec';
import { type TrackPath, trackPaths } from '../document/paths';
import type { TrackDocument } from '../document/types';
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
}

/** Measurements are refined to this, mm. */
export const CLEARANCE_ERROR_MM = 0.05;

/** Lines further apart than this are never neighbours, mm. */
export const MAX_REACH_MM = 1000;

/** Pairs of samples to compare at most. Beyond it, samples are taken further apart. */
const MAX_PAIRS = 30_000_000;
const MAX_SAMPLES = 120_000;

function samplesOf(paths: readonly TrackPath[], stepMm: number): Sample[] {
  return paths.flatMap((path, index) => {
    const { length, closed } = path.path;
    const n = Math.max(2, Math.ceil(length / stepMm));
    return Array.from({ length: closed ? n : n + 1 }, (_, i): Sample => {
      const s = (length * i) / n;
      const at = pointAtS(path.path, s);
      return { path: index, s, p: at.point, t: at.tangent };
    });
  });
}

/** Where each junction sits on each line, for leaving out its surroundings. */
function junctionStops(graph: TrackGraph, paths: readonly TrackPath[]): Map<number, { s: number; node: number }[]> {
  const stops = new Map<number, { s: number; node: number }[]>();
  const order = new Map(paths.map((p, i) => [p.id, i]));
  for (const e of graph.edges) {
    const i = order.get(e.pathId);
    if (i === undefined) continue;
    const list = stops.get(i) ?? [];
    list.push({ s: e.s0, node: e.from }, { s: e.s1, node: e.to });
    stops.set(i, list);
  }
  return stops;
}

const apartOn = (path: TrackPath, a: number, b: number): number => {
  const d = Math.abs(a - b);
  return path.path.closed ? Math.min(d % path.path.length, path.path.length - (d % path.path.length)) : d;
};

type Cells = Map<string, number[]>;
const cellKey = (p: Vec, cell: number, dx = 0, dy = 0) => `${Math.floor(p.x / cell) + dx},${Math.floor(p.y / cell) + dy}`;

/** Points along all lines, sorted into cells, as close together as the amount of work allows. */
function sampleLines(paths: readonly TrackPath[], cell: number): { samples: Sample[]; grid: Cells; step: number } {
  const total = paths.reduce((sum, p) => sum + p.path.length, 0);
  for (let step = Math.max(CLEARANCE_STEP_MM, total / MAX_SAMPLES); ; step *= 1.6) {
    const samples = samplesOf(paths, step);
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

/** All places where lines run side by side closer than `reachMm`, centre to centre, closest first. */
export function closeApproaches(doc: TrackDocument, reach: number): Approach[] {
  const reachMm = Math.min(reach, MAX_REACH_MM);
  const paths = trackPaths(doc).filter((p) => p.path.length > 0);
  const cell = Math.max(reachMm, 1);
  const { samples, grid, step } = sampleLines(paths, cell);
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
  interface Pair { i: number; j: number; d: number }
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
          const known = best[side][i];
          if (known && known.d <= d) continue;
          const loose = Math.max(0.1 * d, slack);
          if (Math.abs(dot(link, a.t)) > loose || Math.abs(dot(link, b.t)) > loose) continue;
          if (a.path === b.path && apartOn(paths[a.path], a.s, b.s) < 1.3 * d + 2 * paths[a.path].widthMm) continue;
          if (nearSameJunction(a, b)) continue;
          best[side][i] = { i, j, d };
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
      if (pair && (!run || pair.d < (run as Pair).d - 1e-6)) run = pair;
      last = pair;
    }
    close();
  }
  return found.sort((x, y) => x.spaceMm - y.spaceMm);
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
    spaceMm: d - (A.widthMm + B.widthMm) / 2,
  };
}

export interface EdgeGap {
  readonly pathId: string;
  readonly elementId: string;
  readonly point: Vec;
  /** Middle of the line to the edge of the board. Negative when it is outside. */
  readonly centreMm: number;
  readonly spaceMm: number;
}

/** The place where each line comes closest to the edge of the board. */
export function edgeGaps(doc: TrackDocument): EdgeGap[] {
  const { widthMm: w, heightMm: h } = doc.board;
  const toEdge = (p: Vec) => Math.min(p.x, p.y, w - p.x, h - p.y);
  return trackPaths(doc)
    .filter((p) => p.path.length > 0)
    .map((p) => {
      const b = p.path.bounds;
      const centreMm = Math.min(b.minX, b.minY, w - b.maxX, h - b.maxY);
      let point = p.poly.points[0];
      for (const q of p.poly.points) if (toEdge(q) < toEdge(point)) point = q;
      return { pathId: p.id, elementId: p.elementId, point, centreMm, spaceMm: centreMm - p.widthMm / 2 };
    })
    .sort((x, y) => x.spaceMm - y.spaceMm);
}
