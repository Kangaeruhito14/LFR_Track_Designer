/** Connects two open ends with bends of an exact radius. */
import { create } from 'zustand';
import { addElements, elementById } from '@/core/document/edit';
import { connectLines } from '@/core/document/edit-paths';
import { makeLine } from '@/core/document/make';
import { findPath } from '@/core/document/paths';
import type { TrackDocument } from '@/core/document/types';
import { type FreeEnd, freeEnds } from '@/core/editing/ends';
import { connectEnds } from '@/core/geometry/shape';
import { dist } from '@/core/geometry/vec';
import { currentDoc, edit, get, set, showDraft } from '../state/store';
import { type At, type Tool, overlay } from './tool';

let from: FreeEnd | null = null;
let last: At | null = null;

/** Which of the possible ways round is shown. */
export const useConnect = create<{ choice: number; picked: boolean }>(() => ({ choice: 0, picked: false }));

function endNear(at: At): FreeEnd | null {
  let best: FreeEnd | null = null;
  for (const end of freeEnds(currentDoc())) {
    const d = dist(end.point, at.p);
    if (d <= at.near * 3 && (!best || d < dist(best.point, at.p))) best = end;
  }
  return best;
}

/** Two lines become one. When a shape is involved, a line of its own goes between the two. */
function connected(a: FreeEnd, b: FreeEnd): { doc: TrackDocument; id: string } | null {
  const doc = currentDoc();
  const radius = Math.max(get().settings.cornerRadiusMm, 1);
  const { choice } = useConnect.getState();
  if ([a, b].every((e) => elementById(doc, e.elementId)?.type === 'path')) {
    const next = connectLines(doc, { id: a.elementId, end: a.end }, { id: b.elementId, end: b.end }, radius, choice);
    return next === doc ? null : { doc: next, id: a.elementId };
  }
  const [first, second] = [findPath(doc, a.pathId), findPath(doc, b.pathId)];
  const link = first && second ? connectEnds(first.shape, a.end, second.shape, b.end, radius, choice) : null;
  if (!link || link.nodes.length < 2) return null;
  const line = makeLine(doc, link);
  return { doc: addElements(doc, [line]), id: line.id };
}

const same = (a: FreeEnd, b: FreeEnd): boolean => a.pathId === b.pathId && a.end === b.end;

function show(at: At): void {
  last = at;
  const end = endNear(at);
  const next = from && end && !same(from, end) ? connected(from, end) : null;
  showDraft(next?.doc ?? null);
  overlay({
    ...(end ? { snap: { point: end.point, kind: 'end' } } : {}),
    ...(from && !next ? { rays: [{ a: from.point, b: end?.point ?? at.p }] } : {}),
    ...(from && end && !same(from, end) && !next ? { refused: 'No way with this radius' } : {}),
  });
}

export function nextChoice(): void {
  useConnect.setState((s) => ({ choice: s.choice + 1 }));
  if (last) show(last);
}
export const refreshConnection = (): void => { if (last) show(last); };

function reset(): void {
  from = null;
  useConnect.setState({ choice: 0, picked: false });
  showDraft(null);
  overlay();
}

export const connectTool: Tool = {
  cursor: 'crosshair',
  press(at) {
    const end = endNear(at);
    if (!end) {
      reset();
      return;
    }
    if (!from || same(from, end)) {
      from = end;
      useConnect.setState({ choice: 0, picked: true });
      show(at);
      return;
    }
    const next = connected(from, end);
    if (!next) return;
    reset();
    edit('Connect ends', next.doc, { select: [next.id] });
  },
  hover: show,
  leave() {
    showDraft(null);
    overlay();
  },
  key(event) {
    if (event.key === 'Tab' && from) {
      nextChoice();
      return true;
    }
    if (event.key === 'Escape') {
      if (from) reset();
      else set({ tool: 'select' });
      return true;
    }
    return false;
  },
  stop: reset,
};
