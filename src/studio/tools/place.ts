/** Puts down something from the library. What is about to be placed follows the pointer. */
import { componentDef } from '@/core/components/catalog';
import { addElements } from '@/core/document/edit';
import { type Item, itemName, makeComponent, makeMarker, makeProp, makeSpan } from '@/core/document/make';
import { type TrackPath, anchorAt, trackPaths } from '@/core/document/paths';
import type { ComponentElement, TrackDocument, TrackElement } from '@/core/document/types';
import { endsOf, fitEnds } from '@/core/editing/ends';
import { snapPoint } from '@/core/editing/snap';
import { nearestOnPath } from '@/core/geometry/path';
import { applySimilarity, tidyAngle, turnedAngle } from '@/core/geometry/transform';
import { currentDoc, edit, get, set, showDraft } from '../state/store';
import { type At, type Tool, NO_TARGETS, overlay, targetsFor } from './tool';

let turned = 0;
let mirrored = false;
let last: At | null = null;

/** The nearest line, and how far along it. */
export function nearestLine(doc: TrackDocument, at: At, reach: number): { path: TrackPath; s: number } | null {
  let best: { path: TrackPath; s: number; d: number } | null = null;
  for (const path of trackPaths(doc)) {
    const n = nearestOnPath(path.path, at.p);
    if (n && n.distance <= reach && (!best || n.distance < best.d)) best = { path, s: n.s, d: n.distance };
  }
  if (!best) return null;
  const { path } = best.path;
  if (at.mod || path.closed) return best;
  // Start and finish mostly belong right on the end of a line.
  const s = best.s < at.near * 2 ? 0 : path.length - best.s < at.near * 2 ? path.length : best.s;
  return { path: best.path, s };
}

function component(doc: TrackDocument, kind: string, at: At): { element: ComponentElement; joined: boolean } {
  const targets = at.mod ? NO_TARGETS : targetsFor(doc);
  const loose = makeComponent(doc, kind, at.p.x, at.p.y, { rotation: turned, mirrored });
  const fit = fitEnds(endsOf(doc, loose), targets.ends, at.near * 3, true);
  if (fit) {
    const place = applySimilarity(fit.move, loose);
    return { element: { ...loose, ...place, rotation: turnedAngle(fit.move, loose.rotation) }, joined: true };
  }
  const { point, guides } = snapPoint(at.p, targets, at.near, { lines: false });
  overlay({ guides });
  return { element: { ...loose, x: point.x, y: point.y }, joined: false };
}

function ghost(item: Item, at: At): TrackElement | null {
  const doc = currentDoc();
  overlay();
  if (item.type === 'component') {
    const { element, joined } = component(doc, item.kind, at);
    if (joined) overlay({ snap: { point: element, kind: 'end' } });
    return element;
  }
  const line = nearestLine(doc, at, at.near * 9);
  if (item.type === 'span') {
    if (!line) {
      overlay({ refused: 'Move over a line' });
      return null;
    }
    return makeSpan(doc, item.kind, anchorAt(line.path, line.s));
  }
  const place = line ? { on: 'path' as const, at: anchorAt(line.path, line.s) } : { on: 'board' as const, x: Math.round(at.p.x), y: Math.round(at.p.y), rotation: turned };
  if (item.type === 'prop') return makeProp(doc, item.kind, place);
  const marker = makeMarker(doc, item.kind, place);
  // On the last point of a line, a start sends the robot back along it.
  const { path } = line?.path ?? {};
  const atEnd = path && !path.closed && line!.s >= path.length - 1e-6;
  return item.kind === 'start' && atEnd ? { ...marker, reversed: true } : marker;
}

function show(at: At): void {
  last = at;
  const { item } = get();
  const element = item && ghost(item, at);
  showDraft(element ? addElements(currentDoc(), [element]) : null);
}

export function arm(item: Item): void {
  turned = 0;
  mirrored = false;
  set({ tool: 'place', item, selection: new Set(), nodes: new Set(), menu: null });
}

/** Places the item and goes back to selecting. With `more`, the next one is ready at once. */
export function put(at: At, more: boolean): boolean {
  const { item } = get();
  if (!item) return false;
  const element = ghost(item, at);
  overlay();
  if (!element) {
    showDraft(null);
    return false;
  }
  edit(`Add ${itemName(item).toLowerCase()}`, addElements(currentDoc(), [element]), { select: [element.id] });
  if (!more) set({ tool: 'select', item: null });
  return true;
}

export const turnGhost = (by: number): void => {
  turned = tidyAngle(turned + by);
  if (last) show(last);
};
export const mirrorGhost = (): void => {
  mirrored = !mirrored;
  if (last) show(last);
};

export const placeTool: Tool = {
  cursor: 'copy',
  press(at) {
    // A finger hides what it touches, and nothing follows it before. So it may still move until it is lifted.
    if (at.touch) {
      show(at);
      return { move: show, end(now) { put(now, false); } };
    }
    const armed = get().item;
    put(at, at.shift);
    if (at.shift && armed) set({ item: armed });
  },
  hover: show,
  leave() {
    showDraft(null);
    overlay();
  },
  key(event) {
    const { item } = get();
    if (event.key === 'Escape') {
      set({ tool: 'select', item: null });
      return true;
    }
    if (event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey) {
      turnGhost(event.shiftKey ? 15 : 90);
      return true;
    }
    if (event.key.toLowerCase() === 'f' && item?.type === 'component' && componentDef(item.kind)) {
      mirrorGhost();
      return true;
    }
    return false;
  },
  stop() {
    showDraft(null);
    overlay();
    set({ item: null });
  },
};
