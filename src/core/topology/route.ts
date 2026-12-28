/**
 * The way a robot is expected to go, from start to finish.
 *
 * At a crossing a robot goes straight on. Where that is not possible, or where the organiser wants
 * something else, a turn is stored with the document. If the expected way does not reach the finish
 * but another one does, the route says which turns would fix it.
 */
import { nearestOnPath, normalizeS, pointAtS, sToAnchor } from '../geometry/path';
import { type Vec, dot, scale, toDeg, turnBetween } from '../geometry/vec';
import { type TrackPath, isVisible, poseOf, resolveAnchor, trackPaths } from '../document/paths';
import type { MarkerElement, RouteTurn, TrackDocument, Turn } from '../document/types';
import { type Arm, type GraphEdge, type TrackGraph, buildGraph, edgeAt } from './graph';

/** A stretch travelled in one go. `to` is smaller than `from` when it runs against the drawing. */
export interface RouteLeg {
  readonly edge: number;
  readonly pathId: string;
  readonly from: number;
  readonly to: number;
}

export interface RouteOption {
  readonly arm: Arm;
  /** Degrees. Positive turns right. */
  readonly turnDeg: number;
  readonly name: Turn | null;
}

export interface Decision {
  readonly node: number;
  readonly point: Vec;
  readonly arrive: { readonly pathId: string; readonly s: number; readonly forward: boolean };
  /** How far the robot came along this line since the junction before, mm. */
  readonly legMm: number;
  readonly options: readonly RouteOption[];
  readonly taken: number;
  /** 'straight' is what a robot does by itself, 'chosen' was set by the user, 'guess' was a tie. */
  readonly why: 'straight' | 'chosen' | 'guess';
}

export type RouteStatus =
  | 'no-lines' | 'no-start' | 'start-off-line' | 'no-finish' | 'finish-off-line'
  | 'reached' | 'lap' | 'dead-end' | 'endless';

export type EdgeRole = 'route' | 'option' | 'dead-end' | 'island';

export interface Mark {
  readonly markerId: string;
  readonly path: TrackPath;
  readonly s: number;
  readonly point: Vec;
}

export interface Route {
  readonly status: RouteStatus;
  readonly legs: readonly RouteLeg[];
  readonly lengthMm: number;
  readonly decisions: readonly Decision[];
  readonly start?: Mark;
  readonly finish?: Mark;
  /** All turns to store so that the finish is reached, when the expected way does not get there. None may be needed. */
  readonly fix?: readonly RouteTurn[];
  /** What each edge of the graph is for, by edge index. */
  readonly roles: readonly EdgeRole[];
}

/** Once round: there is no finish, or start and finish are the same gate. */
export const isLap = (route: Route): boolean =>
  route.status === 'lap' || (route.status === 'reached' && route.start?.markerId === route.finish?.markerId);

/** Exits this much apart are a tie: a robot could take either. */
const TIE_DEG = 10;
/** Beyond this, an exit is a turn and not straight on. */
const STRAIGHT_DEG = 60;
/** A stored turn belongs to the arrival within this distance of it, mm. */
const TURN_REACH = 40;

export const startMarkers = (doc: TrackDocument): MarkerElement[] =>
  doc.elements.filter((e): e is MarkerElement => e.type === 'marker' && (e.kind === 'start' || e.kind === 'startFinish') && isVisible(doc, e));
export const finishMarkers = (doc: TrackDocument): MarkerElement[] =>
  doc.elements.filter((e): e is MarkerElement => e.type === 'marker' && (e.kind === 'finish' || e.kind === 'startFinish') && isVisible(doc, e));

/** The place on a line that a marker stands for. Null when it is not on or beside any line. */
function markOf(doc: TrackDocument, marker: MarkerElement): (Mark & { heading: Vec }) | null {
  const pose = poseOf(doc, marker);
  if (!pose) return null;
  if (pose.on) {
    const visible = trackPaths(doc).find((p) => p.id === pose.on!.path.id);
    return visible ? { markerId: marker.id, path: visible, s: pose.on.s, point: pose.on.point, heading: pose.heading } : null;
  }
  let best: { path: TrackPath; s: number; point: Vec; distance: number } | null = null;
  for (const path of trackPaths(doc)) {
    const near = nearestOnPath(path.path, pose.point);
    if (near && (!best || near.distance < best.distance)) best = { path, ...near };
  }
  if (!best || best.distance > Math.max(marker.alongMm, marker.acrossMm) / 2 + best.path.widthMm) return null;
  return { markerId: marker.id, path: best.path, s: best.s, point: best.point, heading: pose.heading };
}

/** An edge together with a direction, as one number. */
const directed = (edge: number, forward: boolean): number => edge * 2 + (forward ? 0 : 1);

/** What a robot could do when it arrives at the end of an edge. */
function optionsAt(graph: TrackGraph, edge: GraphEdge, forward: boolean): RouteOption[] {
  const node = graph.nodes[forward ? edge.to : edge.from];
  const arrivedBy = node.arms.find((a) => a.edge === edge.index && a.forward !== forward);
  if (!arrivedBy) return [];
  const heading = scale(arrivedBy.heading, -1);
  const exits = node.arms
    .filter((a) => a !== arrivedBy)
    .map((arm) => ({ arm, turnDeg: toDeg(turnBetween(heading, arm.aim)) }))
    .sort((a, b) => a.turnDeg - b.turnDeg);
  const bySize = [...exits].sort((a, b) => Math.abs(a.turnDeg) - Math.abs(b.turnDeg));
  const straight = bySize.length > 0 && Math.abs(bySize[0].turnDeg) <= STRAIGHT_DEG
    && (bySize.length === 1 || Math.abs(bySize[1].turnDeg) - Math.abs(bySize[0].turnDeg) > TIE_DEG) ? bySize[0] : null;
  const pivot = straight ? straight.turnDeg : 0;
  const nearest = (list: typeof exits, target: number) =>
    list.length === 0 ? null : list.reduce((x, e) => (Math.abs(e.turnDeg - target) < Math.abs(x.turnDeg - target) ? e : x));
  const left = nearest(exits.filter((e) => e !== straight && e.turnDeg < pivot), -90);
  const right = nearest(exits.filter((e) => e !== straight && e.turnDeg >= pivot), 90);
  return exits.map((e) => ({ ...e, name: e === straight ? 'straight' : e === left ? 'left' : e === right ? 'right' : null }));
}

/** Position of a finish along an edge travelled from `from` to `to`, or null when it is not on it. */
function finishOn(edge: GraphEdge, from: number, to: number, finish: Mark, skipStart: boolean): number | null {
  if (edge.pathId !== finish.path.id) return null;
  const { length, closed } = finish.path.path;
  for (const s of closed ? [finish.s, finish.s + length, finish.s - length] : [finish.s]) {
    const along = to >= from ? s - from : from - s;
    if (along >= (skipStart ? 1 : -1e-6) && along <= Math.abs(to - from) + 1e-6) return s;
  }
  return null;
}

/** Shortest distance to the finish from the beginning of every directed edge, with free choice of exits. */
function distancesToFinish(graph: TrackGraph, finish: Mark): number[] {
  const n = graph.edges.length * 2;
  const cost = new Array<number>(n).fill(Infinity);
  const done = new Array<boolean>(n).fill(false);
  for (const e of graph.edges) {
    const f = finishOn(e, e.s0, e.s1, finish, false);
    if (f !== null) cost[directed(e.index, true)] = f - e.s0;
    const b = finishOn(e, e.s1, e.s0, finish, false);
    if (b !== null) cost[directed(e.index, false)] = e.s1 - b;
  }
  for (;;) {
    let best = -1;
    for (let i = 0; i < n; i++) if (!done[i] && cost[i] < Infinity && (best < 0 || cost[i] < cost[best])) best = i;
    if (best < 0) return cost;
    done[best] = true;
    // Everything that can drive onto this edge gets there by first driving its own length.
    const edge = graph.edges[best >> 1];
    const node = graph.nodes[(best & 1) === 0 ? edge.from : edge.to];
    for (const arm of node.arms) {
      const before = directed(arm.edge, !arm.forward);
      if (before === (best ^ 1)) continue;
      const e = graph.edges[arm.edge];
      cost[before] = Math.min(cost[before], cost[best] + e.s1 - e.s0);
    }
  }
}

interface Walk {
  status: 'reached' | 'lap' | 'dead-end' | 'endless';
  legs: RouteLeg[];
  decisions: Decision[];
  length: number;
}

const cache = new WeakMap<TrackDocument, Route>();

export function findRoute(doc: TrackDocument): Route {
  let route = cache.get(doc);
  if (!route) cache.set(doc, (route = compute(doc)));
  return route;
}

function compute(doc: TrackDocument): Route {
  const graph = buildGraph(doc);
  const none = (status: RouteStatus, extra: Partial<Route> = {}): Route => ({
    status, legs: [], lengthMm: 0, decisions: [], roles: rolesOf(graph, null, []), ...extra,
  });
  if (graph.edges.length === 0) return none('no-lines');
  const startMarker = startMarkers(doc)[0];
  if (!startMarker) return none('no-start');
  const start = markOf(doc, startMarker);
  if (!start) return none('start-off-line');

  const finishMarker = startMarker.kind === 'startFinish' ? startMarker : finishMarkers(doc)[0];
  const finish = finishMarker ? markOf(doc, finishMarker) : null;
  const same = finish !== null && finish.markerId === start.markerId;
  const first = edgeAt(graph, start.path.id, start.s, start.path.path.length, start.path.path.closed);
  if (!first) return none('start-off-line');

  // Which way to set off: the way the marker points, unless the line ends right there.
  const wrap = (s: number, e: GraphEdge) => (start.path.path.closed && s < e.s0 - 1e-6 ? s + start.path.path.length : s);
  const s0 = Math.min(Math.max(wrap(start.s, first), first.s0), first.s1);
  const reach = Math.max(startMarker.alongMm, startMarker.acrossMm);
  const loose = (node: number) => graph.nodes[node].kind === 'end';
  let forward = dot(start.heading, pointAtS(start.path.path, start.s).tangent) >= 0;
  if (loose(first.to) && first.s1 - s0 <= reach && s0 - first.s0 > first.s1 - s0) forward = false;
  else if (loose(first.from) && s0 - first.s0 <= reach && first.s1 - s0 > s0 - first.s0) forward = true;

  const toFinish = finish ? distancesToFinish(graph, finish) : null;
  /** 'expected' turns where the document says so, 'straight' ignores that, 'free' takes the shortest way. */
  const walk = (mode: 'expected' | 'straight' | 'free'): Walk => {
    const legs: RouteLeg[] = [];
    const decisions: Decision[] = [];
    const seen = new Set<number>();
    let edge = first;
    let ahead = forward;
    let at = s0;
    let length = 0;
    for (let step = 0; ; step++) {
      const stop = ahead ? edge.s1 : edge.s0;
      const target = finish ? finishOn(edge, at, stop, finish, step === 0 && same) : null;
      if (target !== null) {
        legs.push({ edge: edge.index, pathId: edge.pathId, from: at, to: target });
        return { status: 'reached', legs, decisions, length: length + Math.abs(target - at) };
      }
      if (step > 0 && !finish && edge === first && ahead === forward) {
        legs.push({ edge: edge.index, pathId: edge.pathId, from: at, to: s0 });
        return { status: 'lap', legs, decisions, length: length + Math.abs(s0 - at) };
      }
      const key = directed(edge.index, ahead);
      if (step > 0 && seen.has(key)) return { status: 'endless', legs, decisions, length };
      if (step > 0) seen.add(key);
      legs.push({ edge: edge.index, pathId: edge.pathId, from: at, to: stop });
      length += Math.abs(stop - at);

      const options = optionsAt(graph, edge, ahead);
      if (options.length === 0) return { status: 'dead-end', legs, decisions, length };
      let taken = 0;
      if (options.length > 1) {
        const path = trackPaths(doc).find((p) => p.id === edge.pathId)!;
        const arrive = { pathId: edge.pathId, s: normalizeS(path.path, stop), forward: ahead };
        const cost = (o: RouteOption) => toFinish?.[directed(o.arm.edge, o.arm.forward)] ?? Infinity;
        const cheapest = options.reduce((x, o, i) => (cost(o) < cost(options[x]) - 1e-6 ? i : x), 0);
        const straight = options.findIndex((o) => o.name === 'straight');
        const wanted = mode === 'expected' ? storedTurn(doc, arrive) : null;
        const chosen = wanted ? options.findIndex((o) => o.name === wanted) : -1;
        let why: Decision['why'] = 'straight';
        if (mode === 'free') taken = cheapest;
        else if (chosen >= 0) {
          taken = chosen;
          why = 'chosen';
        } else if (straight >= 0) taken = straight;
        else {
          why = 'guess';
          taken = cost(options[cheapest]) < Infinity ? cheapest
            : options.reduce((x, o, i) => (Math.abs(o.turnDeg) < Math.abs(options[x].turnDeg) ? i : x), 0);
        }
        const node = ahead ? edge.to : edge.from;
        decisions.push({ node, point: graph.nodes[node].point, arrive, legMm: Math.abs(stop - at), options, taken, why });
      }
      const next = options[taken].arm;
      edge = graph.edges[next.edge];
      ahead = next.forward;
      at = ahead ? edge.s0 : edge.s1;
    }
  };

  const expected = walk('expected');
  let fix: RouteTurn[] | undefined;
  if (finish && expected.status !== 'reached') {
    // A turn chosen by hand may be all that is wrong. The way without it is what the organiser had before.
    if (expected.decisions.some((d) => d.why === 'chosen') && walk('straight').status === 'reached') fix = [];
    else {
      const best = walk('free');
      if (best.status === 'reached') fix = turnsFor(doc, best);
    }
  }
  const base = {
    legs: expected.legs, lengthMm: expected.length, decisions: expected.decisions, start, fix,
    ...(finish ? { finish } : {}),
  };
  const roles = rolesOf(graph, first, expected.legs, finish);
  if (!finishMarker && expected.status !== 'lap') return { ...base, status: expected.status === 'dead-end' ? 'no-finish' : expected.status, roles };
  if (!finishMarker) return { ...base, status: 'lap', roles };
  if (!finish) return { ...base, status: 'finish-off-line', roles };
  return { ...base, status: expected.status, roles };
}


function storedTurn(doc: TrackDocument, arrive: Decision['arrive']): Turn | null {
  let best: { turn: Turn; miss: number } | null = null;
  for (const t of doc.route.turns) {
    if (t.at.pathId !== arrive.pathId || t.forward !== arrive.forward) continue;
    const at = resolveAnchor(doc, t.at);
    if (!at) continue;
    const apart = Math.abs(at.s - arrive.s);
    const miss = at.path.path.closed ? Math.min(apart, at.path.path.length - apart) : apart;
    if (miss <= TURN_REACH && (!best || miss < best.miss)) best = { turn: t.turn, miss };
  }
  return best?.turn ?? null;
}

/** The stored form of a turn at a decision. */
export function turnAt(doc: TrackDocument, arrive: Decision['arrive'], turn: Turn): RouteTurn | null {
  const path = trackPaths(doc).find((p) => p.id === arrive.pathId);
  return path ? { at: { pathId: path.id, ...sToAnchor(path.shape, arrive.s) }, forward: arrive.forward, turn } : null;
}

/** Sets the turn for one arrival, replacing what was stored for it. */
export function setTurn(doc: TrackDocument, arrive: Decision['arrive'], turn: Turn | null): TrackDocument {
  const others = doc.route.turns.filter((t) => {
    if (t.at.pathId !== arrive.pathId || t.forward !== arrive.forward) return true;
    const at = resolveAnchor(doc, t.at);
    return !at || Math.abs(at.s - arrive.s) > TURN_REACH;
  });
  const stored = turn ? turnAt(doc, arrive, turn) : null;
  return { ...doc, route: { turns: stored ? [...others, stored] : others } };
}

/** The turns to store so the expected way becomes this one. Going straight on needs none. */
function turnsFor(doc: TrackDocument, walk: Walk): RouteTurn[] {
  return walk.decisions.flatMap((d) => {
    const o = d.options[d.taken];
    if (!o.name || o.name === 'straight') return [];
    const turn = turnAt(doc, d.arrive, o.name);
    return turn ? [turn] : [];
  });
}

/** Says what every edge is for: on the route, another way round, a dead end, or not connected. */
function rolesOf(graph: TrackGraph, first: GraphEdge | null, legs: readonly RouteLeg[], finish?: Mark | null): EdgeRole[] {
  const onRoute = new Set(legs.map((l) => l.edge));
  const degree = graph.nodes.map((n) => n.arms.length);
  const dead = new Set<number>();
  const queue = graph.nodes.filter((n) => degree[n.index] === 1).map((n) => n.index);
  const finishEdge = finish ? edgeAt(graph, finish.path.id, finish.s, finish.path.path.length, finish.path.path.closed)?.index : undefined;
  while (queue.length > 0) {
    const node = queue.pop()!;
    const arm = graph.nodes[node].arms.find((a) => !dead.has(a.edge));
    if (!arm || onRoute.has(arm.edge) || arm.edge === finishEdge || arm.edge === first?.index) continue;
    dead.add(arm.edge);
    const e = graph.edges[arm.edge];
    for (const end of [e.from, e.to]) {
      degree[end] -= 1;
      if (degree[end] === 1) queue.push(end);
    }
  }
  const home = first ? graph.part[first.from] : -1;
  return graph.edges.map((e) => {
    if (onRoute.has(e.index)) return 'route';
    if (first && graph.part[e.from] !== home) return 'island';
    return dead.has(e.index) ? 'dead-end' : 'option';
  });
}
