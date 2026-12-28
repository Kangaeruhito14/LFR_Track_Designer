/** Commands that work on whole things: move, turn, order, group, lock, delete. */
import { boundsOf } from '@/core/document/bounds';
import {
  type IdSet, anchorOf, attachedTo, changeElements, elementById, isLoose, looseCount, removeElements, transformElements, withAnchor,
} from '@/core/document/edit';
import { kindName } from '@/core/document/make';
import { anchorAt, resolveAnchor } from '@/core/document/paths';
import type { Id, TrackDocument, TrackElement } from '@/core/document/types';
import { isPickable } from '@/core/editing/hit';
import * as B from '@/core/geometry/bounds';
import { type Similarity, flipAbout, moveBy, turnAbout } from '@/core/geometry/transform';
import { countOf } from '@/core/units';
import { say } from '@/ui/messages';
import { type StudioState, currentDoc, edit, get, select, set } from '../state/store';
import { isAttached } from '../tools/handles';
import { movePoints, removePoints } from './lines';

export const chosen = (s: StudioState = get()): TrackElement[] => s.history.present.elements.filter((e) => s.selection.has(e.id));

/** How many of the selected things can be moved and turned. */
export const looseChosen = (s: StudioState): number => looseCount(s.history.present, s.selection);

/** Letters are never mirrored, so there is nothing to mirror about a single text. */
export function canFlip(s: StudioState): boolean {
  const loose = chosen(s).filter(isLoose);
  return loose.length > 1 || (loose.length === 1 && loose[0].type !== 'text');
}

export function selectAll(): void {
  const doc = currentDoc();
  select(doc.elements.filter((e) => isPickable(doc, e)).map((e) => e.id));
}

/** The selection, and everything else on the board that is of the same kind: all gaps, all zigzags. */
export function sameKind(s: StudioState = get()): Id[] {
  const doc = s.history.present;
  const kinds = new Set(chosen(s).map(kindName));
  return doc.elements.filter((e) => s.selection.has(e.id) || (kinds.has(kindName(e)) && isPickable(doc, e))).map((e) => e.id);
}

export function removeSelection(): void {
  const s = get();
  if (s.tool === 'points' && s.nodes.size > 0) {
    removePoints();
    return;
  }
  const doc = currentDoc();
  const free = new Set(chosen(s).filter((e) => !e.locked).map((e) => e.id));
  if (free.size === 0) {
    if (s.selection.size > 0) say('This is locked. Unlock it before deleting it.');
    return;
  }
  // Markers and gaps cannot exist without their line, so say how many go with it.
  const along = [...attachedTo(doc, free)].filter((id) => !free.has(id)).length;
  edit('Delete', removeElements(doc, free), { select: [] });
  if (along > 0) say(`${countOf(along, 'thing')} on the line ${along === 1 ? 'was' : 'were'} deleted with it.`);
}

function applyTo(label: string, make: (box: B.Bounds) => Similarity): void {
  const { selection } = get();
  const doc = currentDoc();
  const box = boundsOf(doc, selection);
  if (B.isEmpty(box)) return;
  const next = transformElements(doc, selection, make(box));
  edit(label, next);
}

export const turnBy = (deg: number): void => applyTo('Turn', (box) => turnAbout(B.center(box), deg));
export const flip = (axis: 'x' | 'y'): void => applyTo('Mirror', (box) => flipAbout(B.center(box), axis));

/** Moves with the arrow keys. Things on a line slide along it. */
export function nudge(dx: number, dy: number): boolean {
  const s = get();
  if (s.tool === 'points' && s.nodes.size > 0) {
    movePoints(dx, dy);
    return true;
  }
  const things = chosen(s);
  if (things.length === 0) return false;
  const merge = `nudge ${[...s.selection].join(' ')}`;
  if (things.every(isAttached)) {
    const by = dx + dy;
    edit('Move', (doc) => things.reduce((next, e) => slide(next, e.id, by), doc), { merge });
  } else {
    edit('Move', (doc) => transformElements(doc, s.selection, moveBy(dx, dy)), { merge });
  }
  return true;
}

function slide(doc: TrackDocument, id: Id, by: number): TrackDocument {
  return changeElements(doc, new Set([id]), (e) => {
    const at = anchorOf(e);
    const here = at && resolveAnchor(doc, at);
    if (!here || e.locked) return e;
    const { path } = here.path;
    const s = path.closed ? (here.s + by + path.length) % path.length : Math.min(Math.max(here.s + by, 0), path.length);
    return withAnchor(e, anchorAt(here.path, s));
  });
}

/** Sets or removes a flag. The flag is absent, not false, when it is off. */
function flag(label: string, ids: IdSet, key: 'locked' | 'hidden', on: boolean): void {
  edit(label, (doc) => changeElements(doc, ids, (e) => {
    const { [key]: _, ...rest } = e;
    return (on ? { ...rest, [key]: true } : rest) as TrackElement;
  }));
}

export function toggleLock(): void {
  const { selection } = get();
  const on = !chosen().every((e) => e.locked);
  flag(on ? 'Lock' : 'Unlock', selection, 'locked', on);
}

export function hideSelection(): void {
  const { selection } = get();
  flag('Hide', selection, 'hidden', true);
  select([]);
  say(`${countOf(selection.size, 'thing')} hidden. Hidden lines do not print.`, 'plain', { label: 'Show again', run: showEverything });
}

export function showEverything(): void {
  const hidden = new Set(currentDoc().elements.filter((e) => e.hidden).map((e) => e.id));
  if (hidden.size > 0) flag('Show', hidden, 'hidden', false);
}

export function setFlag(id: Id, key: 'locked' | 'hidden', on: boolean): void {
  const e = elementById(currentDoc(), id);
  if (e) flag(key === 'locked' ? (on ? 'Lock' : 'Unlock') : on ? 'Hide' : 'Show', new Set([id]), key, on);
}

/** Escape: back out one step at a time. */
export function backOut(): void {
  const s = get();
  if (s.menu) set({ menu: null });
  else if (s.nodes.size > 0) set({ nodes: new Set() });
  else if (s.finding) set({ finding: null });
  else if (s.tool !== 'select') set({ tool: 'select' });
  else if (s.selection.size > 0) select([]);
}
