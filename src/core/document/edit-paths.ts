/**
 * Editing lines inside a document.
 *
 * When an operation changes which nodes a line has, everything attached to it is moved to the
 * nearest place on the new line, so a gap or a start box never gets lost by accident.
 */
import {
  type PathShape, nearestOnPath, pointAtS, reversePath,
} from '../geometry/path';
import {
  type End, chain, closeShape, connectEnds, continueShape, joinShapes, splitShape,
} from '../geometry/shape';
import { dot } from '../geometry/vec';
import { anchorOf, elementById, withAnchor } from './edit';
import { newId } from './ids';
import { type TrackPath, anchorAt, findPath, pathsOf, resolveAnchor } from './paths';
import type { Id, PathAnchor, PathElement, TrackDocument, TrackElement } from './types';

/** Finds the new home of an attachment: the nearest place on any of the lines given. */
function rehome(
  before: TrackDocument, anchor: PathAnchor, homes: readonly TrackPath[],
): { at: PathAnchor; turned: boolean } | null {
  const old = resolveAnchor(before, anchor);
  if (!old) return null;
  let best: { path: TrackPath; s: number; distance: number } | null = null;
  for (const path of homes) {
    const near = nearestOnPath(path.path, old.point);
    if (near && (!best || near.distance < best.distance)) best = { path, s: near.s, distance: near.distance };
  }
  if (!best) return null;
  const tangent = pointAtS(best.path.path, best.s).tangent;
  return { at: anchorAt(best.path, best.s), turned: dot(tangent, old.tangent) < 0 };
}

/**
 * Swaps one or more lines for others and re-attaches what sat on them. `after` already holds the
 * new lines; `gone` are the ids of lines whose attachments need a new home.
 */
function reattach(before: TrackDocument, after: TrackDocument, gone: ReadonlySet<Id>, homeIds: readonly Id[]): TrackDocument {
  const homes = homeIds.flatMap((id) => {
    const e = elementById(after, id);
    return e && (e.type === 'path' || e.type === 'component') ? pathsOf(e, after.line.widthMm) : [];
  });
  const elements = after.elements.flatMap((e): TrackElement[] => {
    const anchor = anchorOf(e);
    if (!anchor || !gone.has(anchor.pathId)) return [e];
    const home = rehome(before, anchor, homes);
    if (!home) return [];
    const moved = withAnchor(e, home.at);
    if (!home.turned) return [moved];
    // The line now runs the other way. Keep the thing itself exactly as it was.
    if (moved.type === 'marker') return [{ ...moved, reversed: !moved.reversed }];
    if (moved.type === 'prop') return [{ ...moved, offsetMm: -moved.offsetMm }];
    return [moved];
  });
  const turns = after.route.turns.flatMap((t) => {
    if (!gone.has(t.at.pathId)) return [t];
    const home = rehome(before, t.at, homes);
    return home ? [{ ...t, at: home.at, forward: t.forward !== home.turned }] : [];
  });
  return { ...after, elements, route: { turns } };
}

const pathElement = (doc: TrackDocument, id: Id): PathElement | null => {
  const e = elementById(doc, id);
  return e?.type === 'path' ? e : null;
};

/** Replaces elements in place, keeping the stacking order. */
function swap(doc: TrackDocument, id: Id, replacements: readonly TrackElement[]): TrackDocument {
  return { ...doc, elements: doc.elements.flatMap((e) => (e.id === id ? replacements : [e])) };
}

/** Gives a line a new shape. Pass `reattachAll` when nodes were added, removed or renumbered. */
export function setShape(doc: TrackDocument, id: Id, shape: PathShape, reattachAll = false): TrackDocument {
  const element = pathElement(doc, id);
  if (!element || element.shape === shape) return doc;
  const after = swap(doc, id, [{ ...element, shape }]);
  return reattachAll ? reattach(doc, after, new Set([id]), [id]) : after;
}

export function reverseLine(doc: TrackDocument, id: Id): TrackDocument {
  const element = pathElement(doc, id);
  return element ? setShape(doc, id, reversePath(element.shape), true) : doc;
}

export function closeLine(doc: TrackDocument, id: Id): TrackDocument {
  const element = pathElement(doc, id);
  return element ? setShape(doc, id, closeShape(element.shape), true) : doc;
}

/** Cuts a line. Returns the ids of the parts. */
export function splitLine(doc: TrackDocument, id: Id, s: number): { doc: TrackDocument; ids: Id[] } {
  const element = pathElement(doc, id);
  if (!element) return { doc, ids: [] };
  const parts = splitShape(element.shape, s);
  if (parts.length === 1 && parts[0] === element.shape) return { doc, ids: [id] };
  const elements = parts.map((shape, i): PathElement => ({ ...element, id: i === 0 ? id : newId('e'), shape }));
  const ids = elements.map((e) => e.id);
  return { doc: reattach(doc, swap(doc, id, elements), new Set([id]), ids), ids };
}

export interface LineEnd {
  readonly id: Id;
  readonly end: End;
}

/** Joins two ends. The two ends of one line close it; the ends of two lines make them one. */
export function joinLines(doc: TrackDocument, a: LineEnd, b: LineEnd): TrackDocument {
  if (a.id === b.id) return a.end === b.end ? doc : closeLine(doc, a.id);
  const first = pathElement(doc, a.id);
  const second = pathElement(doc, b.id);
  if (!first || !second || first.shape.closed || second.shape.closed) return doc;
  const shape = joinShapes(first.shape, a.end, second.shape, b.end);
  const merged = swap(swap(doc, b.id, []), a.id, [{ ...first, shape }]);
  return reattach(doc, merged, new Set([a.id, b.id]), [a.id]);
}

/** Connects two ends with bends of an exact radius, making one line (or one closed lap). */
export function connectLines(doc: TrackDocument, a: LineEnd, b: LineEnd, radius: number, choice = 0): TrackDocument {
  const first = pathElement(doc, a.id);
  const second = pathElement(doc, b.id);
  if (!first || !second || first.shape.closed || second.shape.closed || (a.id === b.id && a.end === b.end)) return doc;
  const link = connectEnds(first.shape, a.end, second.shape, b.end, radius, choice);
  if (!link || link.nodes.length < 2) return doc;
  if (a.id === b.id) {
    const extended = a.end === 'end' ? chain(first.shape, link) : chain(reversePath(link), first.shape);
    return setShape(doc, a.id, closeShape(extended), true);
  }
  const out = a.end === 'end' ? chain(first.shape, link) : chain(reversePath(link), first.shape);
  const shape = joinShapes(out, a.end, second.shape, b.end);
  const merged = swap(swap(doc, b.id, []), a.id, [{ ...first, shape }]);
  return reattach(doc, merged, new Set([a.id, b.id]), [a.id]);
}

/** Continues a line with a ready-made section. */
export function extendLine(doc: TrackDocument, line: LineEnd, section: PathShape): TrackDocument {
  const element = pathElement(doc, line.id);
  if (!element || element.shape.closed) return doc;
  return setShape(doc, line.id, continueShape(element.shape, line.end, section), true);
}

/** Turns a component into plain lines that can be edited point by point. */
export function convertToLines(doc: TrackDocument, id: Id): { doc: TrackDocument; ids: Id[] } {
  const element = elementById(doc, id);
  if (element?.type !== 'component') return { doc, ids: element ? [id] : [] };
  const lines = pathsOf(element, doc.line.widthMm);
  const groupId = element.groupId ?? (lines.length > 1 ? newId('g') : undefined);
  const elements = lines.map((line): PathElement => {
    const base: PathElement = {
      id: newId('e'), type: 'path', layerId: element.layerId, shape: line.shape, cap: 'flat', join: element.join,
    };
    return {
      ...base,
      ...(element.name ? { name: element.name } : {}),
      ...(element.widthMm ? { widthMm: element.widthMm } : {}),
      ...(groupId ? { groupId } : {}),
    };
  });
  const ids = elements.map((e) => e.id);
  return { doc: reattach(doc, swap(doc, id, elements), new Set(lines.map((l) => l.id)), ids), ids };
}

/** Every open end on the board, for snapping and for the join tools. */
export function openEnds(doc: TrackDocument): { line: LineEnd; path: TrackPath; point: { x: number; y: number } }[] {
  return doc.elements.flatMap((e) => {
    if (e.type !== 'path' || e.hidden || e.shape.closed || e.shape.nodes.length < 2) return [];
    const path = findPath(doc, e.id);
    if (!path) return [];
    const { nodes } = e.shape;
    return [
      { line: { id: e.id, end: 'start' as const }, path, point: nodes[0] },
      { line: { id: e.id, end: 'end' as const }, path, point: nodes[nodes.length - 1] },
    ];
  });
}
