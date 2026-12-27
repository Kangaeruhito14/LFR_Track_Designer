/**
 * The pen: draws a line point by point.
 *
 * Corners get the radius from the tool bar. In arc mode every new piece leaves the last one without
 * a corner. Dragging while placing a point makes a free curve. Lengths and turns can be typed.
 */
import { create } from 'zustand';
import { addElements, elementById } from '@/core/document/edit';
import { joinLines, setShape } from '@/core/document/edit-paths';
import { makeLine } from '@/core/document/make';
import type { TrackDocument } from '@/core/document/types';
import type { FreeEnd } from '@/core/editing/ends';
import { type Snap, snapDirection, snapPoint } from '@/core/editing/snap';
import { type PathShape, endHeadings, makeNode, reversePath } from '@/core/geometry/path';
import { freeNodeId } from '@/core/geometry/shape';
import { type Vec, addScaled, clamp, dist, len, rotate, scale, sub, tidyVec, toDeg, toRad, turnBetween, unit } from '@/core/geometry/vec';
import { formatAngle, formatLength } from '@/core/units';
import { currentDoc, edit, get, set, showDraft } from '../state/store';
import { type At, type Drag, type Tool, NO_TARGETS, moved, overlay, targetsFor } from './tool';

interface Drawing {
  readonly id: string;
  readonly shape: PathShape;
  /** An existing line goes on. Otherwise a new one is made. */
  readonly continues: boolean;
  /** Direction to leave the first point in, when it sits on the end of a shape. */
  readonly heading?: Vec;
}

/** For the tool bar. */
export const usePen = create<{ points: number }>(() => ({ points: 0 }));

let drawing: Drawing | null = null;
let last: At | null = null;

const keep = (next: Drawing | null): void => {
  drawing = next;
  usePen.setState({ points: next?.shape.nodes.length ?? 0 });
};
export const isDrawing = (): boolean => drawing !== null;

const text = (mm: number): string => formatLength(mm, currentDoc().displayUnit);

function docWith({ id, shape, continues }: Drawing): TrackDocument {
  const doc = currentDoc();
  if (shape.nodes.length < 2) return doc;
  return continues ? setShape(doc, id, shape, true) : addElements(doc, [{ ...makeLine(doc, shape), id }]);
}

const headingOf = (d: Drawing): Vec | undefined => (d.shape.nodes.length > 1 ? endHeadings(d.shape).end : d.heading);

/** The line with one more point. */
function extended(d: Drawing, p: Vec): PathShape {
  const { nodes } = d.shape;
  const tip = nodes[nodes.length - 1];
  let bulge: number | undefined;
  const heading = headingOf(d);
  if (get().pen.mode === 'arc' && heading && !tip.out) {
    const turn = turnBetween(heading, sub(p, tip));
    if (Math.abs(turn) > 1e-4) bulge = Math.tan(clamp(turn, -toRad(170), toRad(170)) / 2);
  }
  const radius = get().settings.cornerRadiusMm || undefined;
  return { closed: false, nodes: [...nodes.slice(0, -1), makeNode({ ...tip, bulge }), makeNode({ id: freeNodeId(d.shape), ...tidyVec(p), radius })] };
}

function targets(d: Drawing | null) {
  // The start of the line is where it can be closed, so it counts as a point of its own.
  return targetsFor(currentDoc(), d?.continues ? new Set([d.id]) : undefined, d?.shape.nodes.slice(0, -1));
}

interface Place {
  readonly snap: Snap;
  readonly closes: boolean;
}

function placeOf(at: At): Place {
  const free = at.mod ? NO_TARGETS : targets(drawing);
  if (!drawing) return { snap: snapPoint(at.p, free, at.near), closes: false };
  const { nodes } = drawing.shape;
  const first = nodes[0];
  if (nodes.length > 2 && dist(first, at.p) <= at.near * 1.4) return { snap: { point: { x: first.x, y: first.y }, kind: 'end', guides: [] }, closes: true };
  const tip = nodes[nodes.length - 1];
  return { snap: at.shift ? snapDirection(tip, at.p, free, at.near) : snapPoint(at.p, free, at.near), closes: false };
}

function show(at: At): void {
  last = at;
  const { snap, closes } = placeOf(at);
  const marks = { guides: snap.guides, ...(snap.kind === 'grid' || snap.kind === 'free' ? {} : { snap }) };
  if (!drawing) {
    showDraft(null);
    overlay({ ...marks, ...(snap.end && continuable(snap.end) ? { readout: { at: at.p, lines: ['Continue this line'] } } : {}) });
    return;
  }
  const { nodes } = drawing.shape;
  const tip = nodes[nodes.length - 1];
  const way = sub(snap.point, tip);
  const size = len(way);
  const heading = headingOf(drawing);
  if (size < 1e-6) return;
  const shape = closes ? { ...drawing.shape, closed: true } : extended(drawing, snap.point);
  showDraft(docWith({ ...drawing, shape }));
  const turn = heading ? toDeg(turnBetween(heading, way)) : null;
  overlay({
    ...marks,
    readout: {
      at: at.p,
      lines: closes ? ['Close the lap'] : [text(size), turn === null ? `${formatAngle(toDeg(Math.atan2(way.y, way.x)))}` : Math.abs(turn) < 0.05 ? 'Straight on' : `${formatAngle(Math.abs(turn))} ${turn > 0 ? 'right' : 'left'}`],
    },
  });
}

/** Lines can be continued from their open end. Shapes keep their form, so they only lend their direction. */
function continuable(end: FreeEnd): boolean {
  const e = elementById(currentDoc(), end.elementId);
  return e?.type === 'path' && !e.locked;
}

function begin(at: At): void {
  const { snap } = placeOf(at);
  const doc = currentDoc();
  if (snap.end && continuable(snap.end)) {
    const e = elementById(doc, snap.end.elementId)!;
    if (e.type === 'path') {
      keep({ id: e.id, shape: snap.end.end === 'end' ? e.shape : reversePath(e.shape), continues: true });
      return;
    }
  }
  const radius = get().settings.cornerRadiusMm || undefined;
  const fresh = makeLine(doc, { closed: false, nodes: [makeNode({ id: 'n0', ...tidyVec(snap.point), radius })] });
  keep({ id: fresh.id, shape: fresh.shape, continues: false, ...(snap.end ? { heading: snap.end.heading } : {}) });
}

/** While the button stays down after placing a point, the point becomes a smooth one with handles. */
function pullHandles(start: At): Drag {
  let active = false;
  return {
    move(at) {
      active ||= moved(start, at);
      if (!active || !drawing) return;
      const { nodes } = drawing.shape;
      const tip = nodes[nodes.length - 1];
      const out = sub(at.p, tip);
      const before = nodes[nodes.length - 2];
      const next = [
        ...nodes.slice(0, -2),
        ...(before ? [makeNode({ ...before, bulge: undefined })] : []),
        makeNode({ ...tip, radius: undefined, out, in: before ? scale(out, -1) : undefined }),
      ];
      keep({ ...drawing, shape: { closed: false, nodes: next } });
      showDraft(docWith(drawing!));
      overlay({ rays: [{ a: addScaled(tip, out, -1), b: at.p }] });
    },
    end() { overlay(); },
  };
}

export function finishLine(): void {
  if (!drawing) return;
  const done = drawing;
  keep(null);
  overlay();
  if (done.shape.nodes.length < 2) {
    showDraft(null);
    return;
  }
  edit(done.continues ? 'Continue line' : 'Draw line', docWith(done), { select: [done.id] });
}

/** Takes back the last point. */
export function dropPoint(): void {
  if (!drawing) return;
  const { nodes } = drawing.shape;
  if (nodes.length <= 1) {
    keep(null);
    showDraft(null);
    overlay();
    return;
  }
  const rest = nodes.slice(0, -1);
  rest[rest.length - 1] = makeNode({ ...rest[rest.length - 1], bulge: undefined });
  keep({ ...drawing, shape: { closed: false, nodes: rest } });
  if (last) show(last);
}

/** Adds a point by its distance, and by the turn to the right from the current direction. */
export function addPoint(lengthMm: number, turnDeg: number | null): void {
  if (!drawing || lengthMm <= 0) return;
  const { nodes } = drawing.shape;
  const tip = nodes[nodes.length - 1];
  const aim = last ? unit(sub(last.p, tip)) : { x: 1, y: 0 };
  const way = turnDeg === null ? aim : rotate(headingOf(drawing) ?? { x: 1, y: 0 }, toRad(turnDeg));
  keep({ ...drawing, shape: extended(drawing, addScaled(tip, way, lengthMm)) });
  showDraft(docWith(drawing));
}

export const setPenMode = (mode: 'straight' | 'arc'): void => {
  set({ pen: { mode } });
  if (drawing && last) show(last);
};

export const penTool: Tool = {
  cursor: 'crosshair',
  press(at, clicks) {
    if (!drawing) {
      begin(at);
      return pullHandles(at);
    }
    if (clicks === 2) {
      finishLine();
      return;
    }
    const { snap, closes } = placeOf(at);
    if (closes) {
      const closed = { ...drawing, shape: { ...drawing.shape, closed: true } };
      keep(closed);
      finishLine();
      return;
    }
    const tip = drawing.shape.nodes[drawing.shape.nodes.length - 1];
    if (dist(tip, snap.point) < 0.01) return;
    keep({ ...drawing, shape: extended(drawing, snap.point) });
    if (snap.end) {
      // Reaching the end of another line completes the drawing, and makes one line of the two.
      const done = drawing;
      const other = snap.end;
      const merge = continuable(other);
      keep(null);
      overlay();
      edit('Draw line', merge ? joinLines(docWith(done), { id: done.id, end: 'end' }, { id: other.elementId, end: other.end }) : docWith(done), { select: [done.id] });
      return;
    }
    showDraft(docWith(drawing));
    return pullHandles(at);
  },
  hover: show,
  leave() {
    if (!drawing) overlay();
  },
  key(event) {
    if (event.key === 'Enter' || (event.key === 'Escape' && drawing)) {
      if (!drawing) return false;
      finishLine();
      return true;
    }
    if ((event.key === 'Backspace' || event.key === 'Delete') && drawing) {
      dropPoint();
      return true;
    }
    if (event.key === 'Tab') {
      setPenMode(get().pen.mode === 'arc' ? 'straight' : 'arc');
      return true;
    }
    if (drawing && /^[0-9]$/.test(event.key)) {
      // Typing a number means "this long". The field takes the first digit, too.
      const field = document.querySelector<HTMLInputElement>('[data-field="pen-length"]');
      field?.focus();
      field?.select();
      return false;
    }
    return false;
  },
  stop: finishLine,
};
