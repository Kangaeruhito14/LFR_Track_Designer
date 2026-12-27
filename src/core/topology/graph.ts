/**
 * The track as a network: junctions joined by stretches of line.
 *
 * This is what lets the program say "the finish cannot be reached" or "this branch goes nowhere".
 * It is derived from the drawing every time and never stored, so it cannot disagree with it.
 */
import { pointAtS } from '../geometry/path';
import { CLUSTER_MM, JOIN_MM } from '../geometry/tolerance';
import { type Vec, dist, scale, sub, unit } from '../geometry/vec';
import { type TrackPath, trackPaths } from '../document/paths';
import type { TrackDocument } from '../document/types';
import { type Contacts, findContacts } from './contacts';

export type NodeKind = 'end' | 'joint' | 'junction' | 'loop';

/** One stretch of line leaving a node. */
export interface Arm {
  readonly edge: number;
  /** Leaves along the edge in the direction it was drawn. */
  readonly forward: boolean;
  /** Direction of departure, unit length. */
  readonly heading: Vec;
  /**
   * Direction to a point a little further along. Branches that peel away smoothly all leave in the
   * same direction, and only this tells left from right.
   */
  readonly aim: Vec;
}

export interface GraphNode {
  readonly index: number;
  readonly kind: NodeKind;
  readonly point: Vec;
  readonly arms: readonly Arm[];
}

/** A stretch of one line between two nodes. s1 may exceed the length when it wraps round a lap. */
export interface GraphEdge {
  readonly index: number;
  readonly pathId: string;
  readonly s0: number;
  readonly s1: number;
  readonly from: number;
  readonly to: number;
}

export interface TrackGraph {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly contacts: Contacts;
  /** For each node, which connected part of the track it belongs to. */
  readonly part: readonly number[];
  readonly parts: number;
}

/** How far along a branch to look when deciding whether it goes left or right, mm. */
const LOOK_AHEAD_MM = 30;

class Union {
  private readonly parent: number[] = [];
  add(): number {
    this.parent.push(this.parent.length);
    return this.parent.length - 1;
  }
  find(i: number): number {
    while (this.parent[i] !== i) i = this.parent[i] = this.parent[this.parent[i]];
    return i;
  }
  join(a: number, b: number): void {
    this.parent[this.find(a)] = this.find(b);
  }
}

const cache = new WeakMap<TrackDocument, TrackGraph>();

export function buildGraph(doc: TrackDocument): TrackGraph {
  let graph = cache.get(doc);
  if (!graph) {
    graph = compute(trackPaths(doc).filter((p) => p.path.pieces.length > 0), findContacts(doc));
    cache.set(doc, graph);
  }
  return graph;
}

function compute(paths: readonly TrackPath[], contacts: Contacts): TrackGraph {
  // 1. Every contact is a candidate node. Candidates at the same spot become one.
  const union = new Union();
  const spots: Vec[] = [];
  const stops = new Map<string, { s: number; spot: number }[]>(paths.map((p) => [p.id, []]));
  /** Spots by the square they lie in. Squares are as wide as a cluster, so only the neighbours have to be compared. */
  const squares = new Map<string, number[]>();
  const spotAt = (point: Vec): number => {
    const i = union.add();
    spots.push(point);
    const [col, row] = [Math.floor(point.x / CLUSTER_MM), Math.floor(point.y / CLUSTER_MM)];
    for (let c = col - 1; c <= col + 1; c++) {
      for (let r = row - 1; r <= row + 1; r++) {
        for (const j of squares.get(`${c} ${r}`) ?? []) if (dist(spots[j], point) <= CLUSTER_MM) union.join(i, j);
      }
    }
    const own = squares.get(`${col} ${row}`);
    if (own) own.push(i);
    else squares.set(`${col} ${row}`, [i]);
    return i;
  };
  const addStop = (pathId: string, s: number, spot: number): void => {
    stops.get(pathId)?.push({ s, spot });
  };
  for (const c of contacts.contacts) {
    const spot = spotAt(c.point);
    addStop(c.a.pathId, c.a.s, spot);
    addStop(c.b.pathId, c.b.s, spot);
  }

  // 2. Cut every line at its stops.
  const raw: { pathId: string; s0: number; s1: number; from: number; to: number }[] = [];
  for (const p of paths) {
    const { length, closed } = p.path;
    const list = stops.get(p.id)!;
    if (!closed) {
      const trimmed = (side: 'start' | 'end') => contacts.trims.find((t) => t.pathId === p.id && t.side === side)?.s;
      const lo = trimmed('start') ?? 0;
      const hi = trimmed('end') ?? length;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].s < lo - 1e-9 || list[i].s > hi + 1e-9) list.splice(i, 1);
      for (const s of [lo, hi]) {
        if (!list.some((stop) => Math.abs(stop.s - s) <= JOIN_MM)) addStop(p.id, s, spotAt(pointAtS(p.path, s).point));
      }
    } else if (list.length === 0) {
      addStop(p.id, 0, spotAt(pointAtS(p.path, 0).point));
    }
    list.sort((a, b) => a.s - b.s);
    // Stops that ended up in the same node and next to each other are one stop.
    const unique = list.filter((stop, i) => i === 0 || union.find(stop.spot) !== union.find(list[i - 1].spot) || stop.s - list[i - 1].s > 3 * CLUSTER_MM);
    if (closed) {
      const first = unique[0];
      const last = unique[unique.length - 1];
      if (unique.length > 1 && union.find(first.spot) === union.find(last.spot) && first.s + length - last.s <= 3 * CLUSTER_MM) unique.pop();
      unique.forEach((stop, i) => {
        const next = unique[(i + 1) % unique.length];
        raw.push({ pathId: p.id, s0: stop.s, s1: i + 1 < unique.length ? next.s : next.s + length, from: stop.spot, to: next.spot });
      });
    } else {
      for (let i = 1; i < unique.length; i++) {
        raw.push({ pathId: p.id, s0: unique[i - 1].s, s1: unique[i].s, from: unique[i - 1].spot, to: unique[i].spot });
      }
    }
  }

  // 3. Number the nodes and collect what leaves each of them.
  const index = new Map<number, number>();
  const points: Vec[] = [];
  const numberOf = (spot: number): number => {
    const root = union.find(spot);
    let i = index.get(root);
    if (i === undefined) {
      i = points.length;
      index.set(root, i);
      points.push(spots[spot]);
    }
    return i;
  };
  const edges = raw.map((e, i): GraphEdge => ({
    index: i, pathId: e.pathId, s0: e.s0, s1: e.s1, from: numberOf(e.from), to: numberOf(e.to),
  }));
  const byId = new Map(paths.map((p) => [p.id, p]));
  const arms: Arm[][] = points.map(() => []);
  for (const e of edges) {
    const { path } = byId.get(e.pathId)!;
    // Look a hair inside the edge, so a corner exactly on the node gives the right side of it.
    const nudge = Math.min(0.05, (e.s1 - e.s0) / 4);
    const ahead = Math.min(LOOK_AHEAD_MM, (e.s1 - e.s0) / 2);
    arms[e.from].push({
      edge: e.index, forward: true, heading: pointAtS(path, e.s0 + nudge).tangent,
      aim: unit(sub(pointAtS(path, e.s0 + ahead).point, pointAtS(path, e.s0).point)),
    });
    arms[e.to].push({
      edge: e.index, forward: false, heading: scale(pointAtS(path, e.s1 - nudge).tangent, -1),
      aim: unit(sub(pointAtS(path, e.s1 - ahead).point, pointAtS(path, e.s1).point)),
    });
  }

  // 4. Which parts hang together.
  const parts = new Union();
  points.forEach(() => parts.add());
  for (const e of edges) parts.join(e.from, e.to);
  const names = new Map<number, number>();
  const part = points.map((_, i) => {
    const root = parts.find(i);
    if (!names.has(root)) names.set(root, names.size);
    return names.get(root)!;
  });

  const nodes = points.map((point, i): GraphNode => {
    const n = arms[i].length;
    const loop = n === 2 && arms[i][0].edge === arms[i][1].edge;
    return { index: i, point, arms: arms[i], kind: loop ? 'loop' : n === 1 ? 'end' : n === 2 ? 'joint' : 'junction' };
  });
  return { nodes, edges, contacts, part, parts: names.size };
}

/** The edge that contains a place on a line. */
export function edgeAt(graph: TrackGraph, pathId: string, s: number, pathLength: number, closed: boolean): GraphEdge | undefined {
  let best: GraphEdge | undefined;
  let bestMiss = Infinity;
  for (const e of graph.edges) {
    if (e.pathId !== pathId) continue;
    for (const at of closed ? [s, s + pathLength] : [s]) {
      if (at >= e.s0 - 1e-6 && at <= e.s1 + 1e-6) return e;
      const miss = Math.min(Math.abs(at - e.s0), Math.abs(at - e.s1));
      if (miss < bestMiss) {
        bestMiss = miss;
        best = e;
      }
    }
  }
  return best;
}
