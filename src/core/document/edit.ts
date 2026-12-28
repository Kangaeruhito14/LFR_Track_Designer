/**
 * Editing operations on whole elements.
 *
 * Every function takes a document and returns a new one. Things that are attached to a line (gaps,
 * markers, bridges) follow it by themselves, because they store a place on the line and not a
 * position on the board.
 */
import * as B from '../geometry/bounds';
import { mapShape } from '../geometry/path';
import { type Similarity, applySimilarity, moveBy, tidyAngle, turnedAngle } from '../geometry/transform';
import { componentDef } from '../components/catalog';
import { boundsOf, boundsOfAll, textRoom } from './bounds';
import { newId } from './ids';
import { layerFor } from './make';
import { anchorAt, elementIdOf, poseOf, resolveAnchor } from './paths';
import type { Id, ImageAsset, PathAnchor, TrackDocument, TrackElement } from './types';

export type IdSet = ReadonlySet<Id>;

/** The line an element is attached to, if it is attached to one. */
export function anchorOf(element: TrackElement): PathAnchor | undefined {
  if (element.type === 'span') return element.at;
  if ((element.type === 'marker' || element.type === 'prop') && element.place.on === 'path') return element.place.at;
  return undefined;
}

export function withAnchor(element: TrackElement, at: PathAnchor): TrackElement {
  if (element.type === 'span') return { ...element, at };
  if (element.type === 'marker' || element.type === 'prop') return { ...element, place: { on: 'path', at } };
  return element;
}

export const elementById = (doc: TrackDocument, id: Id): TrackElement | undefined => doc.elements.find((e) => e.id === id);

export function changeElements(
  doc: TrackDocument, ids: IdSet, change: (element: TrackElement) => TrackElement,
): TrackDocument {
  let changed = false;
  const elements = doc.elements.map((e) => {
    if (!ids.has(e.id)) return e;
    const next = change(e);
    if (next !== e) changed = true;
    return next;
  });
  return changed ? { ...doc, elements } : doc;
}

export const changeElement = (doc: TrackDocument, id: Id, change: (element: TrackElement) => TrackElement): TrackDocument =>
  changeElements(doc, new Set([id]), change);

export const addElements = (doc: TrackDocument, elements: readonly TrackElement[]): TrackDocument =>
  elements.length === 0 ? doc : { ...doc, elements: [...doc.elements, ...elements] };

/** Selecting one member of a group selects the group. */
export function withGroups(doc: TrackDocument, ids: Iterable<Id>): Set<Id> {
  const all = new Set(ids);
  const groups = new Set(doc.elements.filter((e) => all.has(e.id) && e.groupId).map((e) => e.groupId));
  if (groups.size > 0) for (const e of doc.elements) if (e.groupId && groups.has(e.groupId)) all.add(e.id);
  return all;
}

/** Everything attached to the given lines. */
export function attachedTo(doc: TrackDocument, ids: IdSet): Set<Id> {
  const found = new Set<Id>();
  for (const e of doc.elements) {
    const at = anchorOf(e);
    if (at && ids.has(elementIdOf(at.pathId))) found.add(e.id);
  }
  return found;
}

/** Drops images that nothing uses any more. */
function usedAssets(elements: readonly TrackElement[], assets: Readonly<Record<Id, ImageAsset>>): Record<Id, ImageAsset> {
  const used = new Set(elements.flatMap((e) => (e.type === 'image' ? [e.assetId] : [])));
  return Object.fromEntries(Object.entries(assets).filter(([id]) => used.has(id)));
}

/** Removes elements, and with a line everything attached to it. */
export function removeElements(doc: TrackDocument, ids: IdSet): TrackDocument {
  const gone = new Set([...ids, ...attachedTo(doc, ids)]);
  const elements = doc.elements.filter((e) => !gone.has(e.id));
  if (elements.length === doc.elements.length) return doc;
  return {
    ...doc,
    elements,
    assets: usedAssets(elements, doc.assets),
    route: { turns: doc.route.turns.filter((t) => !gone.has(elementIdOf(t.at.pathId))) },
  };
}

/** Applies a transform to one element. Attached elements do not change: they follow their line. */
export function transformElement(element: TrackElement, t: Similarity): TrackElement {
  const f = (p: { x: number; y: number }) => applySimilarity(t, p);
  switch (element.type) {
    case 'path':
      return { ...element, shape: mapShape(element.shape, f, { mirrored: t.flip, scale: t.scale }) };
    case 'zone':
      return { ...element, outline: mapShape(element.outline, f, { mirrored: t.flip, scale: t.scale }) };
    case 'component': {
      const params = t.scale === 1 ? element.params : { ...element.params };
      if (t.scale !== 1) {
        for (const spec of componentDef(element.kind)?.params ?? []) {
          if (spec.unit === 'mm') (params as Record<string, number>)[spec.key] = (element.params[spec.key] ?? spec.initial) * t.scale;
        }
      }
      return {
        ...element, ...f(element), params, rotation: turnedAngle(t, element.rotation), mirrored: element.mirrored !== t.flip,
      };
    }
    case 'marker':
    case 'prop': {
      if (element.place.on === 'path') return element;
      const place = { on: 'board' as const, ...f(element.place), rotation: turnedAngle(t, element.place.rotation) };
      return { ...element, place, alongMm: element.alongMm * t.scale, acrossMm: element.acrossMm * t.scale };
    }
    case 'text': {
      const sizeMm = element.sizeMm * t.scale;
      if (!t.flip) return { ...element, ...f(element), rotation: turnedAngle(t, element.rotation), sizeMm };
      // Mirrored letters cannot be read. So the room they take is mirrored, and the words in it stay upright.
      const upright = Math.abs(tidyAngle(t.angleDeg)) > 90 ? 180 : 0;
      const next = { ...element, x: 0, y: 0, rotation: tidyAngle(turnedAngle(t, element.rotation) + upright), sizeMm };
      const [to, from] = [f(textRoom(element).middle), textRoom(next).middle];
      return { ...next, x: to.x - from.x, y: to.y - from.y };
    }
    case 'image': {
      const next = { ...element, ...f(element), rotation: turnedAngle(t, element.rotation), widthMm: element.widthMm * t.scale, heightMm: element.heightMm * t.scale };
      // A flip swaps top and bottom, a mirrored picture left and right. Half a turn lies between the two.
      return t.flip ? { ...next, rotation: tidyAngle(next.rotation + 180), mirrored: !element.mirrored } : next;
    }
    case 'dimension':
      return { ...element, a: f(element.a), b: f(element.b), offsetMm: element.offsetMm * t.scale * (t.flip ? -1 : 1) };
    case 'span':
      return element;
  }
}

export function transformElements(doc: TrackDocument, ids: IdSet, t: Similarity): TrackDocument {
  return changeElements(doc, ids, (e) => (e.locked ? e : transformElement(e, t)));
}

// ── Copying ───────────────────────────────────────────────────────────────

/** A piece of a document that can be pasted into any document. */
export interface Fragment {
  readonly elements: readonly TrackElement[];
  readonly assets: Readonly<Record<Id, ImageAsset>>;
}

/** Copies elements, the things attached to them, and the images they use. */
export function copyElements(doc: TrackDocument, ids: IdSet): Fragment {
  const all = new Set([...ids, ...attachedTo(doc, ids)]);
  const elements = doc.elements.filter((e) => all.has(e.id));
  return { elements, assets: usedAssets(elements, doc.assets) };
}

export function pasteFragment(
  doc: TrackDocument, fragment: Fragment, t: Similarity = moveBy(0, 0),
): { doc: TrackDocument; ids: Set<Id> } {
  const ids = new Map<Id, Id>(fragment.elements.map((e) => [e.id, newId('e')]));
  const groups = new Map<Id, Id>();
  const layers = new Set(doc.layers.map((l) => l.id));
  const elements: TrackElement[] = [];

  for (const source of fragment.elements) {
    let element: TrackElement = { ...source, id: ids.get(source.id)! };
    if (!layers.has(element.layerId)) element = { ...element, layerId: layerFor(doc, element.type) };
    if (source.groupId) {
      if (!groups.has(source.groupId)) groups.set(source.groupId, newId('g'));
      element = { ...element, groupId: groups.get(source.groupId) };
    }
    const at = anchorOf(source);
    if (at) {
      const [lineId, index] = at.pathId.split('/');
      const copied = ids.get(lineId);
      if (copied) {
        element = withAnchor(element, { ...at, pathId: index === undefined ? copied : `${copied}/${index}` });
      } else {
        // Its line was not copied. If that line is here, sit a little further along it.
        const here = resolveAnchor(doc, at);
        if (!here) continue;
        const step = 'alongMm' in element ? element.alongMm : 'lengthMm' in element ? element.lengthMm : 0;
        element = withAnchor(element, anchorAt(here.path, here.s + step * 1.5 + 20));
      }
    }
    elements.push(transformElement(element, t));
  }
  return {
    doc: { ...doc, elements: [...doc.elements, ...elements], assets: { ...doc.assets, ...fragment.assets } },
    ids: new Set(elements.map((e) => e.id)),
  };
}

// ── Order, groups, arrangement ────────────────────────────────────────────

export type OrderMove = 'front' | 'back' | 'forward' | 'backward';

export function reorderElements(doc: TrackDocument, ids: IdSet, move: OrderMove): TrackDocument {
  const picked = doc.elements.filter((e) => ids.has(e.id));
  const rest = doc.elements.filter((e) => !ids.has(e.id));
  if (picked.length === 0 || rest.length === 0) return doc;
  if (move === 'front') return { ...doc, elements: [...rest, ...picked] };
  if (move === 'back') return { ...doc, elements: [...picked, ...rest] };
  const list = [...doc.elements];
  const step = move === 'forward' ? -1 : 1;
  for (let i = move === 'forward' ? list.length - 2 : 1; i >= 0 && i < list.length; i += step) {
    const j = i - step;
    if (ids.has(list[i].id) && !ids.has(list[j].id)) [list[i], list[j]] = [list[j], list[i]];
  }
  return { ...doc, elements: list };
}

export function groupElements(doc: TrackDocument, ids: IdSet): TrackDocument {
  if (ids.size < 2) return doc;
  const groupId = newId('g');
  return changeElements(doc, ids, (e) => ({ ...e, groupId }));
}

export function ungroupElements(doc: TrackDocument, ids: IdSet): TrackDocument {
  return changeElements(doc, withGroups(doc, ids), (e) => {
    if (!e.groupId) return e;
    const { groupId: _, ...rest } = e;
    return rest as TrackElement;
  });
}

export type Alignment = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';

/** What sits on a line follows that line, and what is locked stays. */
export const isLoose = (e: TrackElement): boolean => !e.locked && !anchorOf(e);

/** How many of these can be moved, turned and lined up. A group counts as one. */
export const looseCount = (doc: TrackDocument, ids: IdSet): number =>
  new Set(doc.elements.filter((e) => ids.has(e.id) && isLoose(e)).map((e) => e.groupId ?? e.id)).size;

/** Groups move as one piece when aligning or spacing out. */
function pieces(doc: TrackDocument, ids: IdSet): { ids: Set<Id>; bounds: B.Bounds }[] {
  const seen = new Set<Id>();
  const list: { ids: Set<Id>; bounds: B.Bounds }[] = [];
  for (const e of doc.elements) {
    if (!ids.has(e.id) || seen.has(e.id) || !isLoose(e)) continue;
    const members = withGroups(doc, [e.id]);
    for (const id of members) seen.add(id);
    const bounds = boundsOf(doc, members);
    if (!B.isEmpty(bounds)) list.push({ ids: members, bounds });
  }
  return list;
}

/** Lines things up with each other, or with the board when only one is selected. */
export function alignElements(doc: TrackDocument, ids: IdSet, how: Alignment): TrackDocument {
  const list = pieces(doc, ids);
  if (list.length === 0) return doc;
  const frame = list.length === 1
    ? B.rect(0, 0, doc.board.widthMm, doc.board.heightMm)
    : list.reduce((b, p) => B.union(b, p.bounds), B.EMPTY);
  let next = doc;
  for (const { ids: members, bounds: b } of list) {
    const dx = how === 'left' ? frame.minX - b.minX : how === 'right' ? frame.maxX - b.maxX
      : how === 'centre' ? (frame.minX + frame.maxX - b.minX - b.maxX) / 2 : 0;
    const dy = how === 'top' ? frame.minY - b.minY : how === 'bottom' ? frame.maxY - b.maxY
      : how === 'middle' ? (frame.minY + frame.maxY - b.minY - b.maxY) / 2 : 0;
    if (dx !== 0 || dy !== 0) next = transformElements(next, members, moveBy(dx, dy));
  }
  return next;
}

/** Gives three or more things equal gaps. The outer two stay where they are. */
export function distributeElements(doc: TrackDocument, ids: IdSet, axis: 'x' | 'y'): TrackDocument {
  const list = pieces(doc, ids);
  if (list.length < 3) return doc;
  const lo = (b: B.Bounds) => (axis === 'x' ? b.minX : b.minY);
  const hi = (b: B.Bounds) => (axis === 'x' ? b.maxX : b.maxY);
  list.sort((p, q) => lo(p.bounds) + hi(p.bounds) - lo(q.bounds) - hi(q.bounds));
  const first = list[0].bounds;
  const last = list[list.length - 1].bounds;
  const used = list.reduce((sum, p) => sum + hi(p.bounds) - lo(p.bounds), 0);
  const gap = (hi(last) - lo(first) - used) / (list.length - 1);
  let next = doc;
  let at = hi(first) + gap;
  for (const p of list.slice(1, -1)) {
    const shift = at - lo(p.bounds);
    next = transformElements(next, p.ids, axis === 'x' ? moveBy(shift, 0) : moveBy(0, shift));
    at += hi(p.bounds) - lo(p.bounds) + gap;
  }
  return next;
}

/** Detaches a marker or prop from its line, leaving it exactly where it is. */
export function releaseToBoard(doc: TrackDocument, id: Id): TrackDocument {
  return changeElement(doc, id, (e) => {
    if ((e.type !== 'marker' && e.type !== 'prop') || e.place.on !== 'path') return e;
    const pose = poseOf(doc, e);
    if (!pose) return e;
    const place = { on: 'board' as const, x: pose.point.x, y: pose.point.y, rotation: tidyAngle(pose.angleDeg) };
    return { ...e, place, offsetMm: 0 };
  });
}

/** Changes the size of the board. Content keeps its distance from the chosen side. */
export function resizeBoard(
  doc: TrackDocument, widthMm: number, heightMm: number, keep: { x: 0 | 0.5 | 1; y: 0 | 0.5 | 1 } = { x: 0, y: 0 },
): TrackDocument {
  const dx = (widthMm - doc.board.widthMm) * keep.x;
  const dy = (heightMm - doc.board.heightMm) * keep.y;
  const resized = { ...doc, board: { ...doc.board, widthMm, heightMm } };
  if (dx === 0 && dy === 0) return resized;
  return { ...resized, elements: doc.elements.map((e) => transformElement(e, moveBy(dx, dy))) };
}

/** Moves everything so the content sits in the middle of the board. */
export function centreContent(doc: TrackDocument): TrackDocument {
  const b = boundsOfAll(doc);
  if (B.isEmpty(b)) return doc;
  const t = moveBy((doc.board.widthMm - b.minX - b.maxX) / 2, (doc.board.heightMm - b.minY - b.maxY) / 2);
  return { ...doc, elements: doc.elements.map((e) => transformElement(e, t)) };
}
