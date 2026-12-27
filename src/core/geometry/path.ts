/**
 * From nodes to exact curves.
 *
 * A `PathShape` is what the document stores: nodes with optional handles, bulges and corner radii.
 * `resolvePath` turns it into lines, arcs and cubics laid end to end, with the distance along the
 * path known at every joint. Everything downstream (drawing, measuring, printing, simulating)
 * reads the resolved path, so there is exactly one interpretation of the nodes.
 */
import * as B from './bounds';
import {
  type Segment, arc, arcFromBulge, cubic, curvatureAt, flattenParams, lengthTo, nearestOnSeg, paramAtLength,
  pointAt, segBounds, segEnd, segLength, segStart, sliceSeg, tangentAt,
} from './segment';
import { CORNER_DEG, EPSILON_MM, FLATTEN_MM } from './tolerance';
import {
  type Vec, ZERO, add, addScaled, angleOf, clamp, left, lerp, right, sub, toRad, turnBetween,
} from './vec';

export interface PathNode {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Bézier handle towards the previous node, as an offset from this node. */
  readonly in?: Vec;
  /** Bézier handle towards the next node, as an offset from this node. */
  readonly out?: Vec;
  /** Bends the segment that leaves this node into a circular arc: tan(sweep / 4), positive to the right. */
  readonly bulge?: number;
  /** Rounds this corner with an exact arc of this radius, mm. Applies between two straight segments. */
  readonly radius?: number;
}

export interface PathShape {
  readonly nodes: readonly PathNode[];
  readonly closed: boolean;
}

/** One curve of a resolved path, with the distance from the path's start to each of its ends. */
export interface Piece {
  readonly seg: Segment;
  readonly s0: number;
  readonly s1: number;
  /** True for the arc that rounds a corner. */
  readonly fillet: boolean;
}

/** A place where the path changes direction at a node. */
export interface Corner {
  readonly node: number;
  readonly s: number;
  readonly point: Vec;
  /** Change of heading, radians. Positive turns right. */
  readonly turn: number;
  /** Radius actually used. 0 means the corner is sharp. */
  readonly radius: number;
  /** Radius asked for. Larger than `radius` when the neighbouring corners leave no room. */
  readonly requested: number;
}

export interface ResolvedPath {
  readonly pieces: readonly Piece[];
  readonly length: number;
  readonly closed: boolean;
  /** Distance along the path at each node. At a rounded corner this is the middle of the arc. */
  readonly nodeS: readonly number[];
  readonly corners: readonly Corner[];
  readonly bounds: B.Bounds;
}

const EMPTY_PATH: ResolvedPath = { pieces: [], length: 0, closed: false, nodeS: [], corners: [], bounds: B.EMPTY };

export const edgeCount = (shape: PathShape): number =>
  shape.nodes.length < 2 ? 0 : shape.closed ? shape.nodes.length : shape.nodes.length - 1;

/** The curve between node i and the next one, before corners are rounded. */
export function rawEdge(shape: PathShape, i: number): Segment {
  const a = shape.nodes[i];
  const b = shape.nodes[(i + 1) % shape.nodes.length];
  if (a.out || b.in) {
    // A handle that is missing points a third of the way along the chord, which keeps the
    // curvature finite at that end.
    const c1 = a.out ? add(a, a.out) : lerp(a, b, 1 / 3);
    const c2 = b.in ? add(b, b.in) : lerp(b, a, 1 / 3);
    return cubic({ x: a.x, y: a.y }, c1, c2, { x: b.x, y: b.y });
  }
  return arcFromBulge({ x: a.x, y: a.y }, { x: b.x, y: b.y }, a.bulge ?? 0);
}

const cache = new WeakMap<PathShape, ResolvedPath>();

export function resolvePath(shape: PathShape): ResolvedPath {
  let resolved = cache.get(shape);
  if (!resolved) {
    resolved = resolve(shape);
    cache.set(shape, resolved);
  }
  return resolved;
}

function resolve(shape: PathShape): ResolvedPath {
  const n = shape.nodes.length;
  const edges = edgeCount(shape);
  if (edges === 0) return EMPTY_PATH;

  const raw: Segment[] = [];
  const lengths: number[] = [];
  for (let i = 0; i < edges; i++) {
    const seg = rawEdge(shape, i);
    raw.push(seg);
    lengths.push(segLength(seg));
  }

  // 1. How much of each neighbouring straight line does every rounded corner need?
  const need = new Array<number>(n).fill(0);
  const turns = new Array<number>(n).fill(0);
  const isInner = (i: number) => shape.closed || (i > 0 && i < n - 1);
  for (let i = 0; i < n; i++) {
    if (!isInner(i)) continue;
    const before = (i - 1 + edges) % edges;
    if (lengths[before] < EPSILON_MM || lengths[i] < EPSILON_MM) continue;
    const turn = turnBetween(tangentAt(raw[before], 1), tangentAt(raw[i], 0));
    turns[i] = turn;
    const wanted = shape.nodes[i].radius ?? 0;
    const roundable = raw[before].kind === 'line' && raw[i].kind === 'line';
    if (wanted > 0 && roundable && Math.abs(turn) > toRad(0.05) && Math.abs(turn) < toRad(179.9)) {
      need[i] = wanted * Math.tan(Math.abs(turn) / 2);
    }
  }

  // 2. Two corners that share a line too short for both give way in proportion.
  const room = new Array<number>(n).fill(1);
  for (let e = 0; e < edges; e++) {
    const j = (e + 1) % n;
    const total = need[e] + need[j];
    if (total > lengths[e] && total > 0) {
      const k = lengths[e] / total;
      room[e] = Math.min(room[e], k);
      room[j] = Math.min(room[j], k);
    }
  }

  // 3. Lay the pieces end to end.
  const pieces: Piece[] = [];
  const nodeS = new Array<number>(n).fill(0);
  const corners: Corner[] = [];
  let s = 0;
  const put = (seg: Segment, fillet: boolean): void => {
    const l = segLength(seg);
    if (l < EPSILON_MM) return;
    pieces.push({ seg, s0: s, s1: s + l, fillet });
    s += l;
  };
  const trim = need.map((t, i) => t * room[i]);
  const filletAt = (i: number): Segment | null => {
    if (trim[i] <= EPSILON_MM) return null;
    const node = shape.nodes[i];
    const heading = tangentAt(raw[(i - 1 + edges) % edges], 1);
    const r = trim[i] / Math.tan(Math.abs(turns[i]) / 2);
    const from = addScaled(node, heading, -trim[i]);
    const side = turns[i] > 0 ? right(heading) : left(heading);
    const c = addScaled(from, side, r);
    return arc(c, r, angleOf(sub(from, c)), turns[i]);
  };
  const noteCorner = (i: number, at: number): void => {
    const requested = shape.nodes[i].radius ?? 0;
    const used = trim[i] > EPSILON_MM ? trim[i] / Math.tan(Math.abs(turns[i]) / 2) : 0;
    if (used > 0 || Math.abs(turns[i]) > toRad(CORNER_DEG)) {
      corners.push({
        node: i, s: at, point: { x: shape.nodes[i].x, y: shape.nodes[i].y }, turn: turns[i], radius: used, requested,
      });
    }
  };

  const opening = shape.closed ? filletAt(0) : null;
  if (opening) put(sliceSeg(opening, 0.5, 1), true);

  for (let e = 0; e < edges; e++) {
    const j = (e + 1) % n;
    const seg = raw[e];
    if (lengths[e] >= EPSILON_MM) {
      const t0 = trim[e] / lengths[e];
      const t1 = 1 - trim[j] / lengths[e];
      if (t1 - t0 > 1e-9) put(t0 > 0 || t1 < 1 ? sliceSeg(seg, t0, t1) : seg, false);
    }
    if (j === 0) {
      if (shape.closed && opening) put(sliceSeg(opening, 0, 0.5), true);
      continue;
    }
    const fillet = isInner(j) ? filletAt(j) : null;
    if (fillet) {
      nodeS[j] = s + segLength(fillet) / 2;
      put(fillet, true);
    } else {
      nodeS[j] = s;
    }
    if (isInner(j)) noteCorner(j, nodeS[j]);
  }
  if (shape.closed) noteCorner(0, 0);

  const bounds = pieces.reduce((b, p) => B.union(b, segBounds(p.seg)), B.EMPTY);
  return { pieces, length: s, closed: shape.closed, nodeS, corners, bounds };
}

// ── Asking questions of a resolved path ───────────────────────────────────

/** Brings a distance into range: wraps round a closed path, stops at the ends of an open one. */
export function normalizeS(path: ResolvedPath, s: number): number {
  if (path.length <= 0) return 0;
  if (!path.closed) return clamp(s, 0, path.length);
  const m = s % path.length;
  return m < 0 ? m + path.length : m;
}

export function pieceAt(path: ResolvedPath, s: number): Piece | undefined {
  const { pieces } = path;
  let lo = 0;
  let hi = pieces.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (pieces[m].s1 < s) lo = m + 1;
    else hi = m;
  }
  return pieces[lo];
}

export interface PathPoint {
  readonly s: number;
  readonly point: Vec;
  /** Unit direction of travel. */
  readonly tangent: Vec;
  /** Signed, 1/mm. Positive bends right. */
  readonly curvature: number;
}

export function pointAtS(path: ResolvedPath, distance: number): PathPoint {
  const s = normalizeS(path, distance);
  const piece = pieceAt(path, s);
  if (!piece) return { s: 0, point: ZERO, tangent: { x: 1, y: 0 }, curvature: 0 };
  const t = paramAtLength(piece.seg, s - piece.s0);
  return { s, point: pointAt(piece.seg, t), tangent: tangentAt(piece.seg, t), curvature: curvatureAt(piece.seg, t) };
}

/** The part of a path between two distances, as exact segments. On a closed path s1 may lie past the end. */
export function slicePath(path: ResolvedPath, s0: number, s1: number): Segment[] {
  if (path.length <= 0 || s1 - s0 < EPSILON_MM) return [];
  if (path.closed) {
    if (s1 - s0 >= path.length - EPSILON_MM) {
      const start = normalizeS(path, s0);
      return start < EPSILON_MM
        ? path.pieces.map((p) => p.seg)
        : [...cut(path, start, path.length), ...cut(path, 0, start)];
    }
    const start = normalizeS(path, s0);
    const end = start + (s1 - s0);
    return end <= path.length + EPSILON_MM
      ? cut(path, start, Math.min(end, path.length))
      : [...cut(path, start, path.length), ...cut(path, 0, end - path.length)];
  }
  return cut(path, Math.max(0, s0), Math.min(path.length, s1));
}

function cut(path: ResolvedPath, s0: number, s1: number): Segment[] {
  const out: Segment[] = [];
  for (const piece of path.pieces) {
    const from = Math.max(s0, piece.s0);
    const to = Math.min(s1, piece.s1);
    if (to - from < EPSILON_MM) continue;
    const whole = from <= piece.s0 + EPSILON_MM && to >= piece.s1 - EPSILON_MM;
    out.push(
      whole
        ? piece.seg
        : sliceSeg(piece.seg, paramAtLength(piece.seg, from - piece.s0), paramAtLength(piece.seg, to - piece.s0)),
    );
  }
  return out;
}

export function nearestOnPath(path: ResolvedPath, p: Vec): { s: number; point: Vec; distance: number } | null {
  let best: { s: number; point: Vec; distance: number } | null = null;
  for (const piece of path.pieces) {
    if (best) {
      const b = segBounds(piece.seg);
      const dx = Math.max(b.minX - p.x, 0, p.x - b.maxX);
      const dy = Math.max(b.minY - p.y, 0, p.y - b.maxY);
      if (Math.hypot(dx, dy) >= best.distance) continue;
    }
    const near = nearestOnSeg(piece.seg, p);
    if (!best || near.distance < best.distance) {
      best = { s: piece.s0 + lengthTo(piece.seg, near.t), point: near.point, distance: near.distance };
    }
  }
  return best;
}

// ── Flattening ────────────────────────────────────────────────────────────

/** Straight pieces standing in for a path, with the true distance along the path at every point. */
export interface Polyline {
  readonly points: readonly Vec[];
  readonly s: readonly number[];
  readonly closed: boolean;
}

const polylines = new WeakMap<ResolvedPath, Polyline>();

export function flattenPath(path: ResolvedPath): Polyline {
  let flat = polylines.get(path);
  if (!flat) {
    const points: Vec[] = [];
    const s: number[] = [];
    if (path.pieces.length > 0) {
      points.push(segStart(path.pieces[0].seg));
      s.push(0);
    }
    for (const piece of path.pieces) {
      for (const t of flattenParams(piece.seg, FLATTEN_MM)) {
        points.push(t === 1 ? segEnd(piece.seg) : pointAt(piece.seg, t));
        s.push(t === 1 ? piece.s1 : piece.s0 + lengthTo(piece.seg, t));
      }
    }
    flat = { points, s, closed: path.closed };
    polylines.set(path, flat);
  }
  return flat;
}

/** Flattens loose segments, for example a clipped stretch of a path. */
export function flattenSegments(segs: readonly Segment[], tolerance = FLATTEN_MM): Vec[] {
  if (segs.length === 0) return [];
  const points: Vec[] = [segStart(segs[0])];
  for (const seg of segs) {
    for (const t of flattenParams(seg, tolerance)) points.push(t === 1 ? segEnd(seg) : pointAt(seg, t));
  }
  return points;
}

// ── Attachments ───────────────────────────────────────────────────────────

/**
 * A place on a path that survives editing: the node that starts a segment, and the fraction of the
 * way to the next node. Moving a node far away leaves the attachment where it was.
 */
export interface NodeAnchor {
  readonly nodeId: string;
  readonly f: number;
}

export function anchorToS(shape: PathShape, anchor: NodeAnchor): number {
  const path = resolvePath(shape);
  const n = shape.nodes.length;
  if (n < 2) return 0;
  const found = shape.nodes.findIndex((node) => node.id === anchor.nodeId);
  const i = found < 0 ? 0 : found;
  if (!shape.closed && i === n - 1) return path.length;
  const s0 = path.nodeS[i];
  const s1 = i === n - 1 ? path.length : path.nodeS[i + 1];
  return s0 + (s1 - s0) * clamp(anchor.f, 0, 1);
}

export function sToAnchor(shape: PathShape, distance: number): NodeAnchor {
  const path = resolvePath(shape);
  const s = normalizeS(path, distance);
  const n = shape.nodes.length;
  const edges = edgeCount(shape);
  for (let i = edges - 1; i >= 0; i--) {
    const s0 = path.nodeS[i];
    if (s < s0 && i > 0) continue;
    const s1 = i === n - 1 ? path.length : path.nodeS[i + 1];
    return { nodeId: shape.nodes[i].id, f: s1 - s0 > EPSILON_MM ? clamp((s - s0) / (s1 - s0), 0, 1) : 0 };
  }
  return { nodeId: shape.nodes[0]?.id ?? '', f: 0 };
}

// ── Transforming ──────────────────────────────────────────────────────────

export function reversePath(shape: PathShape): PathShape {
  const { nodes, closed } = shape;
  const n = nodes.length;
  const reversed = nodes.map((_, k): PathNode => {
    const i = n - 1 - k;
    const node = nodes[i];
    // The bulge belongs to the segment that leaves a node, so it moves to the node at the other end.
    const previous = i > 0 ? nodes[i - 1] : closed ? nodes[n - 1] : undefined;
    return makeNode({
      id: node.id, x: node.x, y: node.y, in: node.out, out: node.in, radius: node.radius,
      bulge: previous?.bulge ? -previous.bulge : undefined,
    });
  });
  return { nodes: reversed, closed };
}

/** Moves a shape through a rotation, mirror, shift or uniform scale. `scale` is the size factor of f. */
export function mapShape(shape: PathShape, f: (p: Vec) => Vec, options: { mirrored?: boolean; scale?: number } = {}): PathShape {
  const origin = f(ZERO);
  const turn = (v: Vec | undefined): Vec | undefined => (v ? sub(f(v), origin) : undefined);
  const k = options.scale ?? 1;
  return {
    closed: shape.closed,
    nodes: shape.nodes.map((node) => {
      const p = f(node);
      return makeNode({
        id: node.id, x: p.x, y: p.y, in: turn(node.in), out: turn(node.out),
        bulge: node.bulge && options.mirrored ? -node.bulge : node.bulge,
        radius: node.radius === undefined ? undefined : node.radius * k,
      });
    }),
  };
}

/** Builds a node without the keys that are undefined, so documents stay small and comparable. */
export function makeNode(node: {
  id: string; x: number; y: number; in?: Vec; out?: Vec; bulge?: number; radius?: number;
}): PathNode {
  const out: { -readonly [K in keyof PathNode]: PathNode[K] } = { id: node.id, x: node.x, y: node.y };
  if (node.in) out.in = node.in;
  if (node.out) out.out = node.out;
  if (node.bulge) out.bulge = node.bulge;
  if (node.radius !== undefined && node.radius > 0) out.radius = node.radius;
  return out;
}

/** Heading at the start and end of an open path, pointing along the direction of travel. */
export function endHeadings(shape: PathShape): { start: Vec; end: Vec } {
  const path = resolvePath(shape);
  const first = path.pieces[0];
  const last = path.pieces[path.pieces.length - 1];
  return {
    start: first ? tangentAt(first.seg, 0) : { x: 1, y: 0 },
    end: last ? tangentAt(last.seg, 1) : { x: 1, y: 0 },
  };
}
