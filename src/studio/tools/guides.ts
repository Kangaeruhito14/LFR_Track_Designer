/** Guides that were pulled out of a ruler can be moved, and thrown away by dragging them off the canvas. */
import type { Guide, TrackDocument } from '@/core/document/types';
import type { Vec } from '@/core/geometry/vec';
import { formatLength } from '@/core/units';
import { currentDoc, edit, showDraft } from '../state/store';
import { type At, type Drag, moved, overlay } from './tool';

export function guideNear(doc: TrackDocument, p: Vec, near: number): Guide | null {
  let best: { g: Guide; d: number } | null = null;
  for (const g of doc.guides) {
    const d = Math.abs((g.axis === 'x' ? p.x : p.y) - g.at);
    if (d <= near * 0.6 && (!best || d < best.d)) best = { g, d };
  }
  return best?.g ?? null;
}

/** Closer than this to the edge of the canvas means "throw it away", pixels. */
const EDGE = 22;

export function dragGuide(guide: Guide, start: At): Drag {
  const base = currentDoc();
  const without = { ...base, guides: base.guides.filter((g) => g.id !== guide.id) };
  let next: TrackDocument | null = null;
  const place = (at: At): void => {
    if (!next && !moved(start, at)) return;
    const gone = (guide.axis === 'x' ? at.screen.x : at.screen.y) < EDGE;
    const value = Math.round(guide.axis === 'x' ? at.p.x : at.p.y);
    next = gone ? without : { ...base, guides: base.guides.map((g) => (g.id === guide.id ? { ...g, at: value } : g)) };
    overlay({ readout: { at: at.p, lines: [gone ? 'Remove guide' : formatLength(value, base.displayUnit)] } });
    showDraft(next);
  };
  return {
    move: place,
    end(at) {
      place(at);
      overlay();
      if (next) edit(next === without ? 'Remove guide' : 'Move guide', next);
    },
  };
}
