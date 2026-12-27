/**
 * Editing the points of a single path: add, remove, split, join, smooth, continue.
 *
 * These work on shapes only. `document/edit-paths.ts` applies them to a document and re-attaches
 * whatever sat on the line.
 */
import { type Connection, connections } from './connect';
import {
  type PathNode, type PathShape, edgeCount, endHeadings, makeNode, mapShape, pieceAt, pointAtS, rawEdge, resolvePath,
  reversePath, sToAnchor,
} from './path';
import { type Segment, nearestOnSeg, splitSeg } from './segment';
import { JOIN_MM } from './tolerance';
import { applySimilarity, moveBy } from './transform';
import { type Vec, add, angleOf, dist, fromAngle, len, rotate, scale, sub, unit } from './vec';

export const nodeIndex = (shape: PathShape, id: string): number => shape.nodes.findIndex((n) => n.id === id);

/** An id that is not used in the path yet. Ids are per path, so a counter is enough. */
export function freeNodeId(shape: PathShape): string {
  let max = -1;
  for (const { id } of shape.nodes) {
    const m = /^n(\d+)$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `n${max + 1}`;
}

type NodePatch = { [K in keyof PathNode]?: PathNode[K] | undefined };

export function patchNode(shape: PathShape, id: string, patch: NodePatch): PathShape {
  return { ...shape, nodes: shape.nodes.map((n) => (n.id === id ? makeNode({ ...n, ...patch } as PathNode) : n)) };
}

export function moveNodes(shape: PathShape, ids: ReadonlySet<string>, dx: number, dy: number): PathShape {
  return { ...shape, nodes: shape.nodes.map((n) => (ids.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)) };
}

/** Writes a segment back into the two nodes it runs between. */
function writeEdge(a: PathNode, b: PathNode, seg: Segment): [PathNode, PathNode] {
  if (seg.kind === 'arc') {
    return [makeNode({ ...a, out: undefined, bulge: Math.tan(seg.sweep / 4) }), makeNode({ ...b, in: undefined })];
  }
  if (seg.kind === 'cubic') {
    return [makeNode({ ...a, bulge: undefined, out: sub(seg.c1, a) }), makeNode({ ...b, in: sub(seg.c2, b) })];
  }
  return [makeNode({ ...a, bulge: undefined, out: undefined }), makeNode({ ...b, in: undefined })];
}

/** Adds a node on the line without changing its course. Returns an existing node when one is there. */
export function insertNode(shape: PathShape, s: number): { shape: PathShape; nodeId: string } {
  const path = resolvePath(shape);
  const piece = pieceAt(path, s);
  if (!piece) return { shape, nodeId: shape.nodes[0]?.id ?? '' };
  // A node inside a rounded corner would squeeze the corner, so it goes to the corner's end.
  const at = piece.fillet ? (s - piece.s0 < piece.s1 - s ? piece.s0 : piece.s1) : s;
  const target = pointAtS(path, at).point;
  let i = nodeIndex(shape, sToAnchor(shape, piece.fillet ? at + (at === piece.s0 ? -1e-3 : 1e-3) : at).nodeId);
  if (i >= edgeCount(shape)) i = edgeCount(shape) - 1;
  const raw = rawEdge(shape, i);
  const { t } = nearestOnSeg(raw, target);
  const j = (i + 1) % shape.nodes.length;
  if (dist(target, shape.nodes[i]) < 1e-3) return { shape, nodeId: shape.nodes[i].id };
  if (dist(target, shape.nodes[j]) < 1e-3) return { shape, nodeId: shape.nodes[j].id };

  const id = freeNodeId(shape);
  const [head, tail] = splitSeg(raw, t);
  const p = pointOfSplit(tail);
  const nodes = [...shape.nodes];
  const [a, m1] = writeEdge(nodes[i], { id, x: p.x, y: p.y }, head);
  const [m2, b] = writeEdge(m1, nodes[j], tail);
  nodes[i] = a;
  nodes[j] = b;
  nodes.splice(i + 1, 0, m2);
  return { shape: { ...shape, nodes }, nodeId: id };
}

const pointOfSplit = (tail: Segment): Vec =>
  tail.kind === 'arc' ? add(tail.c, fromAngle(tail.start, tail.r)) : tail.a;

/** Removes nodes. Returns null when too little is left to be a line. */
export function removeNodes(shape: PathShape, ids: ReadonlySet<string>): PathShape | null {
  const kept: PathNode[] = [];
  shape.nodes.forEach((node, i) => {
    if (ids.has(node.id)) return;
    const next = shape.nodes[(i + 1) % shape.nodes.length];
    // An arc needs both of its ends. Without one of them the line runs straight to the next node.
    kept.push(node.bulge && ids.has(next.id) ? makeNode({ ...node, bulge: undefined }) : node);
  });
  if (kept.length < 2) return null;
  return { nodes: kept, closed: shape.closed && kept.length > 2 };
}

/** Cuts an open path in two, or opens a closed one. */
export function splitShape(shape: PathShape, s: number): PathShape[] {
  const path = resolvePath(shape);
  if (!shape.closed && (s < 1e-3 || s > path.length - 1e-3)) return [shape];
  const cut = insertNode(shape, s);
  const { nodes } = cut.shape;
  const i = nodeIndex(cut.shape, cut.nodeId);
  const end = (n: PathNode): PathNode => makeNode({ ...n, radius: undefined, bulge: undefined, out: undefined });
  const start = (n: PathNode): PathNode => makeNode({ ...n, radius: undefined, in: undefined });
  if (shape.closed) {
    const opened = [...nodes.slice(i), ...nodes.slice(0, i)];
    const seam = { ...end(opened[0]), id: freeNodeId(cut.shape) };
    return [{ nodes: [start(opened[0]), ...opened.slice(1), seam], closed: false }];
  }
  if (i === 0 || i === nodes.length - 1) return [shape];
  return [
    { nodes: [...nodes.slice(0, i), end(nodes[i])], closed: false },
    { nodes: [start(nodes[i]), ...nodes.slice(i + 1)], closed: false },
  ];
}

/** Gives every node a fresh id, in order. */
const renumber = (nodes: readonly PathNode[]): PathNode[] => nodes.map((n, i) => ({ ...n, id: `n${i}` }));

/** Puts `next` after `shape`: the end of one meets the start of the other. */
export function chain(shape: PathShape, next: PathShape): PathShape {
  const a = shape.nodes;
  const b = next.nodes;
  const last = a[a.length - 1];
  const first = b[0];
  if (dist(last, first) > JOIN_MM) return { nodes: renumber([...a, ...b]), closed: false };
  const joint = makeNode({ ...last, radius: undefined, bulge: first.bulge, out: first.out });
  return { nodes: renumber([...a.slice(0, -1), joint, ...b.slice(1)]), closed: false };
}

export type End = 'start' | 'end';

/** Joins two open paths at the given ends. The result runs in the direction of the first one. */
export function joinShapes(a: PathShape, aEnd: End, b: PathShape, bEnd: End): PathShape {
  if (aEnd === 'end') return chain(a, bEnd === 'start' ? b : reversePath(b));
  return chain(bEnd === 'end' ? b : reversePath(b), a);
}

/** Closes an open path. Ends that already touch become one node. */
export function closeShape(shape: PathShape): PathShape {
  const { nodes } = shape;
  if (shape.closed || nodes.length < 2) return shape;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (nodes.length > 2 && dist(first, last) <= JOIN_MM) {
    return { nodes: [makeNode({ ...first, in: last.in }), ...nodes.slice(1, -1)], closed: true };
  }
  return nodes.length > 2 || nodes.some((n) => n.bulge || n.in || n.out) ? { nodes, closed: true } : shape;
}

/** Adds a ready-made section to one end, so it leaves smoothly in the direction the line was going. */
export function continueShape(shape: PathShape, end: End, section: PathShape): PathShape {
  if (end === 'start') return renumbered(reversePath(continueShape(reversePath(shape), 'end', section)));
  const heading = angleOf(endHeadings(shape).end);
  const tip = shape.nodes[shape.nodes.length - 1];
  const origin = section.nodes[0];
  const placed = mapShape(section, (p) => add(rotate(sub(p, origin), heading), tip));
  return chain(shape, placed);
}

const renumbered = (shape: PathShape): PathShape => ({ ...shape, nodes: renumber(shape.nodes) });

/** The nodes of "bend, straight, bend" from one pose to another. */
export function connectionShape(start: Vec, startAngle: number, plan: Connection): PathShape {
  const nodes: PathNode[] = [];
  let p = start;
  let a = startAngle;
  const put = (bulge?: number) => nodes.push(makeNode({ id: `n${nodes.length}`, x: p.x, y: p.y, bulge }));
  const bend = (radius: number, sweep: number) => {
    if (Math.abs(sweep) < 1e-7) return;
    // One arc node can hold at most just under a full turn, so long bends are written as two.
    const parts = Math.abs(sweep) > Math.PI * 1.5 ? 2 : 1;
    for (let k = 0; k < parts; k++) {
      const part = sweep / parts;
      put(Math.tan(part / 4));
      const side = (Math.sign(part) * Math.PI) / 2;
      const c = add(p, fromAngle(a + side, radius));
      p = add(c, fromAngle(a - side + part, radius));
      a += part;
    }
  };
  bend(plan.first.radius, plan.first.sweep);
  if (plan.straight > 1e-6) {
    put();
    p = add(p, fromAngle(a, plan.straight));
  }
  bend(plan.second.radius, plan.second.sweep);
  put();
  return { nodes, closed: false };
}

/**
 * Connects two open ends with bends of an exact radius. `choice` steps through the alternatives,
 * shortest first. Null when no route exists.
 */
export function connectEnds(a: PathShape, aEnd: End, b: PathShape, bEnd: End, radius: number, choice = 0): PathShape | null {
  const from = aEnd === 'end' ? a : reversePath(a);
  const to = bEnd === 'start' ? b : reversePath(b);
  const tip = from.nodes[from.nodes.length - 1];
  const angle = angleOf(endHeadings(from).end);
  const options = connections(tip, angle, to.nodes[0], angleOf(endHeadings(to).start), radius);
  const plan = options[choice % Math.max(options.length, 1)];
  return plan ? connectionShape(tip, angle, plan) : null;
}

// ── Kinds of node and segment ─────────────────────────────────────────────

/** Gives a node handles along the line through its neighbours, so the curve passes smoothly. */
export function smoothNode(shape: PathShape, id: string): PathShape {
  const i = nodeIndex(shape, id);
  const n = shape.nodes.length;
  if (i < 0 || n < 2) return shape;
  const node = shape.nodes[i];
  const before = i > 0 ? shape.nodes[i - 1] : shape.closed ? shape.nodes[n - 1] : undefined;
  const after = i < n - 1 ? shape.nodes[i + 1] : shape.closed ? shape.nodes[0] : undefined;
  const direction = unit(sub(after ?? node, before ?? node));
  if (len(direction) === 0) return shape;
  const nodes = shape.nodes.map((other) => (other === before && other.bulge ? makeNode({ ...other, bulge: undefined }) : other));
  nodes[i] = makeNode({
    ...node, bulge: undefined, radius: undefined,
    in: before ? scale(direction, -dist(node, before) / 3) : undefined,
    out: after ? scale(direction, dist(node, after) / 3) : undefined,
  });
  return { ...shape, nodes };
}

/** Removes the handles of a node, leaving a corner that can be rounded. */
export function sharpenNode(shape: PathShape, id: string): PathShape {
  const i = nodeIndex(shape, id);
  if (i < 0) return shape;
  const n = shape.nodes.length;
  const nodes = [...shape.nodes];
  nodes[i] = makeNode({ ...nodes[i], in: undefined, out: undefined });
  // The far handles only made sense together with these.
  const j = i > 0 ? i - 1 : shape.closed ? n - 1 : -1;
  if (j >= 0 && nodes[j].out && shape.nodes[i].in) nodes[j] = makeNode({ ...nodes[j], out: undefined });
  const k = i < n - 1 ? i + 1 : shape.closed ? 0 : -1;
  if (k >= 0 && nodes[k].in && shape.nodes[i].out) nodes[k] = makeNode({ ...nodes[k], in: undefined });
  return { ...shape, nodes };
}

export type EdgeKind = 'line' | 'arc' | 'curve';

export function edgeKind(shape: PathShape, i: number): EdgeKind {
  const seg = rawEdge(shape, i);
  return seg.kind === 'arc' ? 'arc' : seg.kind === 'cubic' ? 'curve' : 'line';
}

/** Turns the segment that leaves a node into a straight, an arc or a free curve. */
export function setEdgeKind(shape: PathShape, i: number, kind: EdgeKind): PathShape {
  const nodes = [...shape.nodes];
  const j = (i + 1) % nodes.length;
  const a = nodes[i];
  const b = nodes[j];
  const chord = sub(b, a);
  if (kind === 'line') {
    nodes[i] = makeNode({ ...a, bulge: undefined, out: undefined });
    nodes[j] = makeNode({ ...nodes[j], in: undefined });
  } else if (kind === 'arc') {
    nodes[i] = makeNode({ ...a, bulge: a.bulge || 0.4142, out: undefined });
    nodes[j] = makeNode({ ...nodes[j], in: undefined });
  } else {
    nodes[i] = makeNode({ ...a, bulge: undefined, out: a.out ?? rotate(scale(chord, 1 / 3), -0.35) });
    nodes[j] = makeNode({ ...nodes[j], in: nodes[j].in ?? rotate(scale(chord, -1 / 3), 0.35) });
  }
  return { ...shape, nodes };
}

/** Rounds every corner between straights, or only the given ones. A radius of 0 makes them sharp. */
export function roundCorners(shape: PathShape, radius: number, ids?: ReadonlySet<string>): PathShape {
  const n = shape.nodes.length;
  return {
    ...shape,
    nodes: shape.nodes.map((node, i) => {
      const isEnd = !shape.closed && (i === 0 || i === n - 1);
      if (isEnd || (ids && !ids.has(node.id))) return node;
      return makeNode({ ...node, radius: radius > 0 ? radius : undefined });
    }),
  };
}

export const moveShape = (shape: PathShape, dx: number, dy: number): PathShape =>
  mapShape(shape, (p) => applySimilarity(moveBy(dx, dy), p));
