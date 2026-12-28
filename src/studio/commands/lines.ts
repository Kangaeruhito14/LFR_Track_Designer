/** Commands that change lines and their points. */
import { changeElement, elementById } from '@/core/document/edit';
import { type LineEnd, closeLine, convertToLines, joinLines, reverseLine, splitLine } from '@/core/document/edit-paths';
import { withAnchor } from '@/core/document/edit';
import { anchorAt, findPath } from '@/core/document/paths';
import type { PathElement, TrackDocument } from '@/core/document/types';
import { type EdgeKind, moveNodes, nodeIndex, patchNode, removeNodes, roundCorners, setEdgeKind, sharpenNode, smoothNode } from '@/core/geometry/shape';
import { dist } from '@/core/geometry/vec';
import { type PathShape, resolvePath } from '@/core/geometry/path';
import { say } from '@/ui/messages';
import { type StudioState, currentDoc, edit, get, set } from '../state/store';
import { switchTool } from '../tools';
import { type Shaped, editedShape, shapeOf, withShape } from '../tools/points';

const lines = (s: StudioState = get()): PathElement[] =>
  s.history.present.elements.filter((e): e is PathElement => s.selection.has(e.id) && e.type === 'path' && !e.locked);

export const lineCount = (s: StudioState): number => lines(s).length;
export const openLineCount = (s: StudioState): number => lines(s).filter((e) => !e.shape.closed).length;

export const reverseSelected = (): void => { edit('Reverse line', (doc) => lines().reduce((next, e) => reverseLine(next, e.id), doc)); };

export function closeSelected(): void {
  edit('Close lap', (doc) => lines().reduce((next, e) => closeLine(next, e.id), doc));
}

/** Makes one line of two, at the ends that are nearest to each other. */
export function joinSelected(): void {
  const [a, b] = lines().filter((e) => !e.shape.closed);
  if (!a || !b) return;
  let best: { from: LineEnd; to: LineEnd; d: number } | null = null;
  const ends = (e: PathElement) => [{ id: e.id, end: 'start' as const, p: e.shape.nodes[0] }, { id: e.id, end: 'end' as const, p: e.shape.nodes[e.shape.nodes.length - 1] }];
  for (const p of ends(a)) {
    for (const q of ends(b)) {
      const d = dist(p.p, q.p);
      if (!best || d < best.d) best = { from: p, to: q, d };
    }
  }
  if (best) edit('Join lines', joinLines(currentDoc(), best.from, best.to), { select: [a.id] });
}

/** Shapes from the library become plain lines whose points can be moved. */
export function convertSelected(): void {
  let doc = currentDoc();
  const made: string[] = [];
  for (const id of get().selection) {
    if (elementById(doc, id)?.locked) continue;
    const result = convertToLines(doc, id);
    doc = result.doc;
    made.push(...result.ids);
  }
  if (!edit('Convert to lines', doc, { select: made })) return;
  if (made.length === 1) switchTool('points');
}

export function roundSelected(): void {
  const { cornerRadiusMm } = get().settings;
  edit('Round corners', (doc) => lines().reduce((next, e) => withShape(next, e.id, roundCorners(e.shape, cornerRadiusMm)), doc));
}

// ── Points ────────────────────────────────────────────────────────────────

/** Changes the shape whose points are shown. */
function reshape(label: string, change: (shape: PathShape, element: Shaped) => PathShape, options: { renumbered?: boolean; merge?: string } = {}): void {
  const element = editedShape(get());
  if (!element) return;
  const next = change(shapeOf(element), element);
  if (next !== shapeOf(element)) edit(label, withShape(currentDoc(), element.id, next, options.renumbered), { merge: options.merge });
}

const each = (change: (shape: PathShape, id: string) => PathShape) => (shape: PathShape): PathShape => [...get().nodes].reduce(change, shape);

export function removePoints(): void {
  const element = editedShape(get());
  if (!element) return;
  const next = removeNodes(shapeOf(element), get().nodes);
  if (!next) {
    say('A line needs at least two points. Delete the whole line instead.');
    return;
  }
  edit('Delete point', withShape(currentDoc(), element.id, next, true), { nodes: [] });
}

export const movePoints = (dx: number, dy: number): void => {
  const { nodes } = get();
  reshape('Move point', (shape) => moveNodes(shape, nodes, dx, dy), { merge: `nudge ${[...nodes].join(' ')}` });
};
export const placePoint = (id: string, at: { x?: number; y?: number }): void => reshape('Move point', (shape) => patchNode(shape, id, at));

export type PointKind = 'corner' | 'rounded' | 'smooth';

export function setPointKind(kind: PointKind): void {
  const radius = get().settings.cornerRadiusMm || 100;
  reshape('Change point', each((shape, id) => {
    if (kind === 'smooth') return smoothNode(shape, id);
    const sharp = sharpenNode(shape, id);
    return patchNode(sharp, id, { radius: kind === 'rounded' ? sharp.nodes[nodeIndex(sharp, id)].radius ?? radius : undefined });
  }));
}

export const setPointRadius = (radius: number): void =>
  reshape('Round corner', each((shape, id) => patchNode(sharpenNode(shape, id), id, { radius: radius > 0 ? radius : undefined })), { merge: `radius ${[...get().nodes].join(' ')}` });

export const setEdge = (edge: number, kind: EdgeKind): void => reshape('Change line', (shape) => setEdgeKind(shape, edge, kind));
export const setEdgeBulge = (edge: number, bulge: number): void =>
  reshape('Bend line', (shape) => patchNode(shape, shape.nodes[edge].id, { bulge: bulge || undefined, out: undefined }), { merge: `bulge ${edge}` });

/** Moves the second point so that the straight between the two gets this length. */
export function setEdgeLength(edge: number, lengthMm: number): void {
  reshape('Change length', (shape) => {
    const a = shape.nodes[edge];
    const b = shape.nodes[(edge + 1) % shape.nodes.length];
    const d = dist(a, b);
    if (d < 1e-6) return shape;
    const k = lengthMm / d;
    return patchNode(shape, b.id, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  }, { merge: `length ${edge}` });
}

/** Cuts the line at the chosen point. A closed lap opens there. */
export function splitAtPoint(): void {
  const s = get();
  const element = editedShape(s);
  const [id] = s.nodes;
  if (element?.type !== 'path' || s.nodes.size !== 1) return;
  const i = nodeIndex(element.shape, id);
  const { doc, ids } = splitLine(currentDoc(), element.id, resolvePath(element.shape).nodeS[i]);
  if (!edit('Split line', doc, { select: ids })) {
    say('An end of the line cannot be split.');
    return;
  }
  if (ids.length > 1) set({ tool: 'select' });
}

/** Moves something that hangs on a line to an exact distance from the line's start. */
export function placeAlong(doc: TrackDocument, id: string, pathId: string, s: number): TrackDocument {
  const path = findPath(doc, pathId);
  const e = elementById(doc, id);
  if (!path || !e) return doc;
  const at = Math.min(Math.max(s, 0), path.path.length);
  return changeElement(doc, id, (x) => withAnchor(x, anchorAt(path, at)));
}
