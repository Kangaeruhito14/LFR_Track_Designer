/** The select tool: pick, move, turn and scale whole things. */
import { boundsOf } from '@/core/document/bounds';
import {
  anchorOf, attachedTo, changeElement, copyElements, elementById, pasteFragment, releaseToBoard, transformElements, withAnchor,
} from '@/core/document/edit';
import { anchorAt, resolveAnchor, trackPaths } from '@/core/document/paths';
import type { Id, TrackDocument, TrackElement } from '@/core/document/types';
import { endsOf, fitEnds } from '@/core/editing/ends';
import { elementsIn, hitsAt } from '@/core/editing/hit';
import { snapMove, snapPoint } from '@/core/editing/snap';
import * as B from '@/core/geometry/bounds';
import { nearestOnPath } from '@/core/geometry/path';
import { moveBy, scaleAbout, tidyAngle, turnAbout } from '@/core/geometry/transform';
import { type Vec, dot, right, sub, toDeg, turnBetween, unit } from '@/core/geometry/vec';
import { formatAngle, formatLength } from '@/core/units';
import { currentDoc, edit, get, select, set, showDraft, toggle } from '../state/store';
import { dragGuide, guideNear } from './guides';
import { type Handle, gripsOf, handleNear, isAttached } from './handles';
import { type At, type Drag, type Tool, NO_TARGETS, moved, overlay, targetsFor } from './tool';

const length = (mm: number) => formatLength(mm, currentDoc().displayUnit);
export const boxBetween = (a: Vec, b: Vec): B.Bounds => ({ minX: Math.min(a.x, b.x), minY: Math.min(a.y, b.y), maxX: Math.max(a.x, b.x), maxY: Math.max(a.y, b.y) });

/** Wraps a drag so that nothing happens before the pointer has really moved. */
export function dragging(start: At, on: { move(at: At): void; end(at: At): void; click?(at: At): void }): Drag {
  let active = false;
  return {
    move(at) {
      active ||= moved(start, at);
      if (active) on.move(at);
    },
    end(at) {
      if (active) {
        on.move(at);
        on.end(at);
      } else on.click?.(at);
      overlay();
    },
  };
}

// ── Moving ────────────────────────────────────────────────────────────────

/** The point of an element that a person expects on the grid. */
function anchorPoint(e: TrackElement | undefined, box: B.Bounds): Vec {
  if (e?.type === 'component' || e?.type === 'text') return { x: e.x, y: e.y };
  if (e?.type === 'path') return e.shape.nodes[0];
  if (e?.type === 'zone') return e.outline.nodes[0];
  return { x: box.minX, y: box.minY };
}

function moveThings(start: At, ids: ReadonlySet<Id>, base: TrackDocument, label: string, click?: () => void): Drag {
  const chosen = base.elements.filter((e) => ids.has(e.id));
  const only = chosen.length === 1 ? chosen[0] : undefined;
  const box = boundsOf(base, ids);
  const moving = { box, ends: chosen.length <= 12 ? chosen.flatMap((e) => endsOf(base, e)) : [], anchor: anchorPoint(only, box) };
  const targets = targetsFor(base, new Set([...ids, ...attachedTo(base, ids)]));
  let next: TrackDocument | null = null;
  return dragging(start, {
    move(at) {
      let by = sub(at.p, start.p);
      if (at.shift) by = Math.abs(by.x) > Math.abs(by.y) ? { x: by.x, y: 0 } : { x: 0, y: by.y };
      const free = at.mod ? NO_TARGETS : targets;
      // A shape turns to fit the end it is brought to. Anything else keeps its direction.
      const shifted = only?.type === 'component' ? endsOf(base, only).map((e) => ({ ...e, point: { x: e.point.x + by.x, y: e.point.y + by.y } })) : [];
      const fit = fitEnds(shifted, free.ends, at.near * 2.5, true);
      if (fit) {
        next = transformElements(transformElements(base, ids, moveBy(by.x, by.y)), ids, fit.move);
        overlay({ snap: { point: fit.fixed.point, kind: 'end' } });
      } else {
        const snap = snapMove(moving, by, free, at.near);
        const held = at.shift ? { x: by.x === 0 ? 0 : snap.by.x, y: by.y === 0 ? 0 : snap.by.y } : snap.by;
        next = transformElements(base, ids, moveBy(held.x, held.y));
        overlay({
          guides: snap.guides, ...(snap.end ? { snap: { point: snap.end.point, kind: 'end' as const } } : {}),
          readout: { at: at.p, lines: [`→ ${length(held.x)}`, `↓ ${length(held.y)}`] },
        });
      }
      showDraft(next);
    },
    end() {
      if (next) edit(label, next, { select: ids });
    },
    click() { click?.(); },
  });
}

/** Slides things that hang on a line along it, or over to another line. Alt puts a marker down anywhere. */
function slideThing(start: At, id: Id, click?: () => void): Drag {
  const base = currentDoc();
  const own = elementById(base, id)!;
  const at0 = resolveAnchor(base, anchorOf(own)!);
  if (!at0) return dragging(start, { move() {}, end() {}, click });
  const lines = trackPaths(base);
  // Keeps the distance between the pointer and the thing, so it does not jump when it is taken.
  const grab = nearestOnPath(at0.path.path, start.p);
  const lead = grab ? at0.s - grab.s : 0;
  let next: TrackDocument | null = null;
  return dragging(start, {
    move(at) {
      if (at.alt && own.type !== 'span') {
        const loose = releaseToBoard(base, id);
        next = transformElements(loose, new Set([id]), moveBy(at.p.x - start.p.x, at.p.y - start.p.y));
        overlay({ readout: { at: at.p, lines: ['Off the line'] } });
      } else {
        let best: { path: (typeof lines)[number]; s: number; d: number } | null = null;
        for (const path of lines) {
          const n = nearestOnPath(path.path, at.p);
          // Stay on the same line unless another one is clearly nearer.
          const d = n ? n.distance + (path.id === at0.path.id ? 0 : at.near) : Infinity;
          if (n && (!best || d < best.d)) best = { path, s: n.s + (path.id === at0.path.id ? lead : 0), d };
        }
        if (!best) return;
        const { path } = best.path;
        let s = path.closed ? ((best.s % path.length) + path.length) % path.length : Math.min(Math.max(best.s, 0), path.length);
        if (!at.mod) {
          const stops = [0, path.length, ...path.corners.map((c) => c.s)];
          const stop = stops.find((x) => Math.abs(x - s) < at.near * 0.8);
          if (stop !== undefined) s = stop;
        }
        next = changeElement(base, id, (e) => withAnchor(e, anchorAt(best!.path, s)));
        overlay({ readout: { at: at.p, lines: [`${length(s)} from the start of the line`] } });
      }
      showDraft(next);
    },
    end() {
      if (next) edit('Move', next, { select: [id] });
    },
    click() { click?.(); },
  });
}

// ── Handles ───────────────────────────────────────────────────────────────

const roundParams = (doc: TrackDocument, ids: ReadonlySet<Id>): TrackDocument => ({
  ...doc,
  elements: doc.elements.map((e) => (ids.has(e.id) && e.type === 'component'
    ? { ...e, params: Object.fromEntries(Object.entries(e.params).map(([k, v]) => [k, Math.round(v)])) } : e)),
});

function useHandle(handle: Handle, start: At): Drag {
  const base = currentDoc();
  const ids = get().selection;
  const only = ids.size === 1 ? elementById(base, [...ids][0]) : undefined;
  const box = boundsOf(base, ids);
  let next: TrackDocument | null = null;
  const finish = (label: string) => () => { if (next) edit(label, next, { select: ids }); };

  if (handle.kind === 'rotate') {
    const centre = B.center(box);
    const from = only && 'rotation' in only ? only.rotation : 0;
    return dragging(start, {
      move(at) {
        let by = toDeg(turnBetween(sub(start.p, centre), sub(at.p, centre)));
        const step = at.shift ? 15 : 1;
        const whole = Math.round((from + by) / step) * step;
        const quarter = Math.round((from + by) / 45) * 45;
        if (!at.mod) by = (Math.abs(quarter - from - by) < 3 ? quarter : whole) - from;
        next = transformElements(base, ids, turnAbout(centre, by));
        overlay({ readout: { at: at.p, lines: [formatAngle(tidyAngle(from + by))] } });
        showDraft(next);
      },
      end: finish('Turn'),
    });
  }
  if (handle.kind === 'scale') {
    return dragging(start, {
      move(at) {
        const about = at.alt ? B.center(box) : handle.from;
        const span = sub(handle.at, about);
        const k = Math.max(0.05, dot(sub(at.p, about), span) / Math.max(dot(span, span), 1e-6));
        next = roundParams(transformElements(base, ids, scaleAbout(about, k)), ids);
        const now = boundsOf(next, ids);
        overlay({ readout: { at: at.p, lines: [`${length(B.width(now))} × ${length(B.height(now))}`] } });
        showDraft(next);
      },
      end: finish('Scale'),
    });
  }
  if (handle.kind === 'span' && only?.type === 'span') {
    const at0 = resolveAnchor(base, only.at);
    if (!at0) return dragging(start, { move() {}, end() {} });
    const { path } = at0.path;
    const fixed = handle.end === 'start' ? at0.s + only.lengthMm / 2 : at0.s - only.lengthMm / 2;
    return dragging(start, {
      move(at) {
        const near = nearestOnPath(path, at.p);
        if (!near) return;
        let s = near.s;
        if (path.closed) s = [s, s - path.length, s + path.length].reduce((a, b) => (Math.abs(b - at0.s) < Math.abs(a - at0.s) ? b : a));
        const size = Math.max(1, Math.round(handle.end === 'start' ? fixed - s : s - fixed));
        const middle = handle.end === 'start' ? fixed - size / 2 : fixed + size / 2;
        next = changeElement(base, only.id, (e) => (e.type === 'span' ? { ...e, lengthMm: size, at: anchorAt(at0.path, path.closed ? (middle + path.length) % path.length : middle) } : e));
        overlay({ readout: { at: at.p, lines: [length(size)] } });
        showDraft(next);
      },
      end: finish('Change length'),
    });
  }
  if (handle.kind === 'measure' && only?.type === 'dimension') {
    const targets = targetsFor(base, ids);
    return dragging(start, {
      move(at) {
        const { a, b } = only;
        if (handle.part === 'offset') {
          const side = right(unit(sub(b, a)));
          next = changeElement(base, only.id, (e) => (e.type === 'dimension' ? { ...e, offsetMm: Math.round(dot(sub(at.p, a), side)) } : e));
        } else {
          const { point, kind } = snapPoint(at.p, at.mod ? NO_TARGETS : targets, at.near);
          next = changeElement(base, only.id, (e) => (e.type === 'dimension' ? { ...e, [handle.part]: point } : e));
          overlay({ snap: { point, kind } });
        }
        showDraft(next);
      },
      end: finish('Change measurement'),
    });
  }
  return dragging(start, { move() {}, end() {} });
}

const CURSORS = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' } as const;

export const selectTool: Tool = {
  cursor: 'default',

  press(at, clicks) {
    const doc = currentDoc();
    const s = get();
    const handle = handleNear(gripsOf(doc, s.selection, s.view.scale), at.p, at.near);
    if (handle) return useHandle(handle, at);

    const hits = hitsAt(doc, at.p, at.near);
    // What is selected stays in hand, even when something else lies on top of it.
    const hit = (at.alt && !hits.some((h) => s.selection.has(h.id)) ? hits[1] : undefined) ?? hits.find((h) => s.selection.has(h.id)) ?? hits[0];
    if (!hit) {
      const guide = guideNear(doc, at.p, at.near);
      if (guide) return dragGuide(guide, at);
      const before = at.shift ? s.selection : new Set<Id>();
      return dragging(at, {
        move(now) {
          const box = boxBetween(at.p, now.p);
          set({ selection: new Set([...before, ...elementsIn(doc, box)]) });
          overlay({ box });
        },
        end() { select(get().selection); },
        click() { if (!at.shift) select([]); },
      });
    }
    const element = elementById(doc, hit.id)!;
    const had = s.selection.has(hit.id);
    if (!had && at.shift) toggle([hit.id]);
    else if (!had) select([hit.id]);
    const chosen = get().selection;
    const click = () => {
      if (clicks === 2 && !at.shift) lookInside(element);
      else if (had && at.shift) toggle([hit.id]);
      // A click on one of several selected things means just that one.
      else if (had && chosen.size > 1) select([hits[0]?.id ?? hit.id]);
    };
    const things = doc.elements.filter((e) => chosen.has(e.id) && !e.locked);
    if (things.length === 0) return dragging(at, { move() {}, end() {}, click });
    if (at.alt) {
      const copy = pasteFragment(doc, copyElements(doc, chosen));
      return moveThings(at, copy.ids, copy.doc, 'Duplicate', click);
    }
    if (isAttached(element) && things.every(isAttached)) return slideThing(at, hit.id, click);
    return moveThings(at, new Set(things.map((e) => e.id)), doc, 'Move', click);
  },

  hover(at) {
    const s = get();
    const doc = currentDoc();
    const handle = handleNear(gripsOf(doc, s.selection, s.view.scale), at.p, at.near);
    const hovered = handle ? null : hitsAt(doc, at.p, at.near)[0]?.id ?? null;
    if (hovered !== s.hovered) set({ hovered });
    const guide = handle || hovered ? null : guideNear(doc, at.p, at.near);
    setCursor(
      handle ? (handle.kind === 'scale' ? CURSORS[handle.corner] : handle.kind === 'rotate' ? 'grab' : 'move')
        : hovered ? 'move' : guide ? (guide.axis === 'x' ? 'col-resize' : 'row-resize') : 'default',
    );
  },
  leave() { set({ hovered: null }); },
  stop() { set({ hovered: null }); },
};

/** What a double click does. It counts on release, so that a quick second press can still begin a move. */
function lookInside(element: TrackElement): void {
  select([element.id]);
  if (element.type === 'path' || element.type === 'zone') set({ tool: 'points' });
  else if (element.type === 'text') focusField('text');
}

/** The cursor belongs to the canvas element and changes too often for React. */
export function setCursor(cursor: string): void {
  const canvas = document.querySelector<HTMLElement>('.canvas');
  if (canvas && canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
}

/** Puts the text cursor into a field of the properties panel. */
export function focusField(name: string): void {
  set({ panel: 'properties' });
  requestAnimationFrame(() => {
    const field = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-field="${name}"]`);
    field?.focus();
    field?.select();
  });
}
