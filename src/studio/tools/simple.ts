/** Tools with a single step: draw an area, write text, measure, move the view. */
import { addElements } from '@/core/document/edit';
import { newId } from '@/core/document/ids';
import { layerFor, makeArea, makeText } from '@/core/document/make';
import { trackPaths } from '@/core/document/paths';
import type { TrackDocument } from '@/core/document/types';
import { snapDirection, snapPoint } from '@/core/editing/snap';
import { makeNode, nearestOnPath } from '@/core/geometry/path';
import { type Vec, addScaled, dist, right, sub, toDeg, unit } from '@/core/geometry/vec';
import { formatAngle, formatLength } from '@/core/units';
import { currentDoc, edit, get, pan, set, showDraft } from '../state/store';
import { boxBetween, dragging, focusField, setCursor } from './select';
import { type At, type Tool, NO_TARGETS, overlay, targetsFor } from './tool';

const text = (mm: number): string => formatLength(mm, currentDoc().displayUnit);
const snapAt = (at: At) => snapPoint(at.p, at.mod ? NO_TARGETS : targetsFor(currentDoc()), at.near);
const showSnap = (at: At): Vec => {
  const snap = snapAt(at);
  overlay({ guides: snap.guides, ...(snap.kind === 'grid' || snap.kind === 'free' ? {} : { snap }) });
  return snap.point;
};
const leave = (): void => overlay();

export const areaTool: Tool = {
  cursor: 'crosshair',
  press(at) {
    const a = snapAt(at).point;
    const doc = currentDoc();
    let element = makeArea(doc, { nodes: [], closed: true });
    return dragging(at, {
      move(now) {
        let b = showSnap(now);
        if (now.shift) {
          const side = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
          b = { x: a.x + Math.sign(b.x - a.x || 1) * side, y: a.y + Math.sign(b.y - a.y || 1) * side };
        }
        const box = boxBetween(a, b);
        const corners = [[box.minX, box.minY], [box.maxX, box.minY], [box.maxX, box.maxY], [box.minX, box.maxY]];
        element = { ...element, outline: { closed: true, nodes: corners.map(([x, y], i) => makeNode({ id: `n${i}`, x, y })) } };
        overlay({ readout: { at: now.p, lines: [`${text(box.maxX - box.minX)} × ${text(box.maxY - box.minY)}`] } });
        showDraft(addElements(doc, [element]));
      },
      end() {
        const [p, , q] = element.outline.nodes;
        if (p && Math.abs(q.x - p.x) >= 1 && Math.abs(q.y - p.y) >= 1) edit('Draw area', addElements(doc, [element]), { select: [element.id] });
        else showDraft(null);
        set({ tool: 'select' });
      },
    });
  },
  hover: showSnap,
  leave,
};

export const textTool: Tool = {
  cursor: 'text',
  press(at) {
    const p = snapAt(at).point;
    const element = makeText(currentDoc(), p.x, p.y);
    edit('Add text', addElements(currentDoc(), [element]), { select: [element.id] });
    set({ tool: 'select' });
    focusField('text');
  },
  hover: showSnap,
  leave,
};

/** A measurement along a line would lie on top of it, so it moves to the side with more room. */
function besideLine(doc: TrackDocument, a: Vec, b: Vec): number {
  const lines = trackPaths(doc);
  const side = right(unit(sub(b, a)));
  const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const room = (offsetMm: number) => Math.min(...lines.map((l) => (nearestOnPath(l.path, addScaled(middle, side, offsetMm))?.distance ?? Infinity) - l.widthMm));
  if (lines.length === 0 || room(0) > 0) return 0;
  const away = Math.round(Math.hypot(doc.board.widthMm, doc.board.heightMm) / 40);
  return room(away) > room(-away) + 1 ? away : -away;
}

export const measureTool: Tool = {
  cursor: 'crosshair',
  press(at) {
    const a = snapAt(at).point;
    const doc = currentDoc();
    const targets = targetsFor(doc);
    let b = a;
    return dragging(at, {
      move(now) {
        const snap = now.shift ? snapDirection(a, now.p, now.mod ? NO_TARGETS : targets, now.near, 45) : snapPoint(now.p, now.mod ? NO_TARGETS : targets, now.near);
        b = snap.point;
        const v = sub(b, a);
        overlay({
          rays: [{ a, b }], guides: snap.guides, ...(snap.kind === 'grid' || snap.kind === 'free' ? {} : { snap }),
          readout: { at: now.p, lines: [text(dist(a, b)), `${text(Math.abs(v.x))} across, ${text(Math.abs(v.y))} down`, formatAngle(toDeg(Math.atan2(v.y, v.x)))] },
        });
      },
      end() {
        if (dist(a, b) < 0.5) return;
        const id = newId('e');
        edit('Add measurement', addElements(doc, [{ id, type: 'dimension', layerId: layerFor(doc, 'dimension'), a, b, offsetMm: besideLine(doc, a, b) }]), { select: [id] });
      },
    });
  },
  hover: showSnap,
  leave,
};

export const handTool: Tool = {
  cursor: 'grab',
  press(at) {
    let before = at.screen;
    setCursor('grabbing');
    return {
      move(now) {
        pan(now.screen.x - before.x, now.screen.y - before.y);
        before = now.screen;
      },
      end() { setCursor(get().tool === 'hand' ? 'grab' : 'default'); },
    };
  },
};
