/** The points tool: change the course of one line, or the outline of one area. */
import { changeElement, elementById } from '@/core/document/edit';
import { joinLines, setShape } from '@/core/document/edit-paths';
import type { PathElement, TrackDocument, ZoneElement } from '@/core/document/types';
import { hitsAt } from '@/core/editing/hit';
import { snapDirection, snapPoint } from '@/core/editing/snap';
import { type PathNode, type PathShape, edgeCount, nearestOnPath, rawEdge, resolvePath, sToAnchor } from '@/core/geometry/path';
import { pointAt } from '@/core/geometry/segment';
import { insertNode, moveNodes, nodeIndex, patchNode } from '@/core/geometry/shape';
import { type Vec, add, addScaled, clamp, dist, dot, left, len, mid, scale, sub, tidy, toDeg, turnBetween, unit } from '@/core/geometry/vec';
import { formatAngle, formatLength } from '@/core/units';
import { currentDoc, edit, get, select, set, showDraft, type StudioState, shownDoc } from '../state/store';
import { boxBetween, dragging, setCursor } from './select';
import { type At, type Drag, type Tool, NO_TARGETS, overlay, targetsFor } from './tool';

export type Shaped = PathElement | ZoneElement;

export const shapeOf = (e: Shaped): PathShape => (e.type === 'path' ? e.shape : e.outline);

/** The one selected thing whose points can be edited. */
export function editedShape(s: StudioState): Shaped | null {
  if (s.selection.size !== 1) return null;
  const e = shownDoc(s).elements.find((x) => s.selection.has(x.id));
  return e && (e.type === 'path' || e.type === 'zone') && !e.locked ? e : null;
}

/** `renumbered`: nodes were added or removed, so markers on the line need a new anchor. */
export const withShape = (doc: TrackDocument, id: string, shape: PathShape, renumbered = false): TrackDocument =>
  elementById(doc, id)?.type === 'path' ? setShape(doc, id, shape, renumbered)
    : changeElement(doc, id, (e) => (e.type === 'zone' ? { ...e, outline: shape } : e));

// ── What can be grabbed ───────────────────────────────────────────────────

export type PointGrip =
  | { readonly kind: 'node'; readonly at: Vec; readonly id: string; readonly chosen: boolean; readonly smooth: boolean }
  | { readonly kind: 'handle'; readonly at: Vec; readonly id: string; readonly side: 'in' | 'out'; readonly from: Vec }
  | { readonly kind: 'radius'; readonly at: Vec; readonly id: string; readonly corner: Vec; readonly inward: Vec; readonly turn: number; readonly radius: number }
  | { readonly kind: 'bend'; readonly at: Vec; readonly edge: number; readonly bent: boolean };

/** The radius dot sits at the middle of the arc's circle, moved out a little so that it never hides the point. */
const DOT_PX = 16;
const CROWDED = 120;

export function pointGrips(shape: PathShape, chosen: ReadonlySet<string>, pxPerMm: number): PointGrip[] {
  const grips: PointGrip[] = [];
  const n = shape.nodes.length;
  const crowded = n > CROWDED;
  for (let i = 0; i < edgeCount(shape); i++) {
    const seg = rawEdge(shape, i);
    const ends = dist(shape.nodes[i], shape.nodes[(i + 1) % n]) * pxPerMm;
    if (seg.kind !== 'cubic' && ends > 48 && !crowded) grips.push({ kind: 'bend', edge: i, at: pointAt(seg, 0.5), bent: seg.kind === 'arc' });
  }
  for (const c of resolvePath(shape).corners) {
    const node = shape.nodes[c.node];
    const before = shape.nodes[(c.node - 1 + n) % n];
    const after = shape.nodes[(c.node + 1) % n];
    const straight = rawEdge(shape, (c.node - 1 + n) % n).kind === 'line' && rawEdge(shape, c.node).kind === 'line';
    if (!straight || Math.abs(c.turn) > 3.1) continue;
    const roomy = Math.min(dist(before, node), dist(node, after)) * pxPerMm > 44 && !crowded;
    if (!roomy && !chosen.has(node.id)) continue;
    const inward = unit(add(unit(sub(before, node)), unit(sub(after, node))));
    grips.push({
      kind: 'radius', id: node.id, corner: node, inward, turn: c.turn, radius: c.radius,
      at: addScaled(node, inward, c.radius / Math.cos(c.turn / 2) + DOT_PX / pxPerMm),
    });
  }
  shape.nodes.forEach((node, i) => {
    const near = [i, i - 1, i + 1].some((j) => shape.nodes[(j + n) % n] && chosen.has(shape.nodes[(j + n) % n].id));
    if (near) for (const side of ['in', 'out'] as const) if (node[side]) grips.push({ kind: 'handle', id: node.id, side, at: add(node, node[side]!), from: node });
    grips.push({ kind: 'node', id: node.id, at: node, chosen: chosen.has(node.id), smooth: Boolean(node.in || node.out) });
  });
  return grips;
}

const ORDER = { node: 0, handle: 1, radius: 2, bend: 3 } as const;

export function gripNear(grips: readonly PointGrip[], p: Vec, near: number): PointGrip | null {
  let best: { g: PointGrip; d: number } | null = null;
  for (const g of grips) {
    const d = dist(g.at, p) + ORDER[g.kind] * near * 0.15;
    if (d <= near * 1.2 && (!best || d < best.d)) best = { g, d };
  }
  return best?.g ?? null;
}

// ── Drags ─────────────────────────────────────────────────────────────────

const text = (mm: number): string => formatLength(mm, currentDoc().displayUnit);

function dragNodes(start: At, element: Shaped, ids: ReadonlySet<string>, grabbed: PathNode, click?: () => void): Drag {
  const base = currentDoc();
  const shape = shapeOf(element);
  const n = shape.nodes.length;
  const others = shape.nodes.filter((x) => !ids.has(x.id));
  const targets = targetsFor(base, new Set([element.id]), others);
  const i = nodeIndex(shape, grabbed.id);
  const neighbour = shape.nodes[i - 1] ?? shape.nodes[i + 1] ?? null;
  const isEnd = element.type === 'path' && !shape.closed && (i === 0 || i === n - 1);
  let next: TrackDocument | null = null;
  let join: { id: string; end: 'start' | 'end' } | null = null;
  return dragging(start, {
    move(at) {
      const free = at.mod ? NO_TARGETS : targets;
      const p = addScaled(at.p, sub(grabbed, start.p), 1);
      const snap = at.shift && neighbour ? snapDirection(neighbour, p, free, at.near) : snapPoint(p, free, at.near);
      const by = sub(snap.point, grabbed);
      next = withShape(base, element.id, moveNodes(shape, ids, by.x, by.y));
      // Dropping one end on another makes one line of the two.
      join = null;
      if (isEnd && ids.size === 1 && !at.alt) {
        const other = snap.end && elementById(base, snap.end.elementId);
        const own = shape.nodes[i === 0 ? n - 1 : 0];
        if (other?.type === 'path') join = { id: other.id, end: snap.end!.end };
        else if (n > 2 && dist(own, snap.point) < 1e-6) join = { id: element.id, end: i === 0 ? 'end' : 'start' };
      }
      overlay({
        guides: snap.guides, ...(snap.kind === 'grid' || snap.kind === 'free' ? {} : { snap }),
        readout: { at: at.p, lines: [join ? 'Joins here' : neighbour && ids.size === 1 ? `${text(dist(neighbour, snap.point))} long` : `${text(snap.point.x)}, ${text(snap.point.y)}`] },
      });
      showDraft(next);
    },
    end() {
      if (!next) return;
      if (join) edit('Join lines', joinLines(next, { id: element.id, end: i === 0 ? 'start' : 'end' }, join), { select: [element.id] });
      else edit('Move point', next, { nodes: ids });
    },
    click() { click?.(); },
  });
}

function dragRadius(start: At, element: Shaped, grip: PointGrip & { kind: 'radius' }): Drag {
  const base = currentDoc();
  const shape = shapeOf(element);
  const cos = Math.cos(grip.turn / 2);
  const offset = dot(sub(start.p, grip.corner), grip.inward) - grip.radius / cos;
  let next: TrackDocument | null = null;
  return dragging(start, {
    move(at) {
      let r = Math.max(0, (dot(sub(at.p, grip.corner), grip.inward) - offset) * cos);
      if (!at.mod) r = Math.round(r / 5) * 5;
      let after = patchNode(shape, grip.id, { radius: r > 0.5 ? r : undefined });
      // Do not ask for more than there is room for.
      const used = resolvePath(after).corners.find((c) => shape.nodes[c.node].id === grip.id)?.radius ?? 0;
      if (used < r - 0.01) after = patchNode(shape, grip.id, { radius: (r = Math.floor(used)) || undefined });
      next = withShape(base, element.id, after);
      overlay({ readout: { at: at.p, lines: [r > 0.5 ? `Radius ${text(r)}` : 'Sharp corner'] } });
      showDraft(next);
    },
    end() { if (next) edit('Round corner', next, { nodes: [grip.id] }); },
  });
}

function dragHandle(start: At, element: Shaped, grip: PointGrip & { kind: 'handle' }): Drag {
  const base = currentDoc();
  const shape = shapeOf(element);
  const node = shape.nodes[nodeIndex(shape, grip.id)];
  const other = grip.side === 'in' ? 'out' : 'in';
  const opposite = node[other];
  const wasSmooth = opposite !== undefined && Math.abs(turnBetween(scale(node[grip.side]!, -1), opposite)) < 0.02;
  let next: TrackDocument | null = null;
  return dragging(start, {
    move(at) {
      const p = at.mod ? at.p : snapPoint(at.p, { ...NO_TARGETS, gridMm: get().settings.snapToGrid ? get().settings.gridMm : 0 }, 0).point;
      const own = sub(p, node);
      // The far handle turns along, so the curve stays smooth. Alt breaks it into a corner.
      const mirrored = opposite && wasSmooth && !at.alt && len(own) > 1e-3 ? { [other]: scale(unit(own), -len(opposite)) } : {};
      next = withShape(base, element.id, patchNode(shape, grip.id, { [grip.side]: own, ...mirrored }));
      showDraft(next);
    },
    end() { if (next) edit('Change curve', next, { nodes: [grip.id] }); },
  });
}

/** Radius of the arc with this bulge over a chord. */
export const bulgeRadius = (chord: number, bulge: number): number => (chord * (1 + bulge * bulge)) / (4 * Math.abs(bulge));

function dragBend(start: At, element: Shaped, edge: number): Drag {
  const base = currentDoc();
  const shape = shapeOf(element);
  const n = shape.nodes.length;
  const a = shape.nodes[edge];
  const b = shape.nodes[(edge + 1) % n];
  const chord = sub(b, a);
  const c = len(chord);
  const across = left(unit(chord));
  // Bends that run on from the neighbouring straights without a corner.
  const smooth: number[] = [];
  const before = shape.closed || edge > 0 ? rawEdge(shape, (edge - 1 + n) % n) : null;
  const after = shape.closed || edge + 1 < n - 1 ? rawEdge(shape, (edge + 1) % n) : null;
  if (before?.kind === 'line') smooth.push(Math.tan(turnBetween(sub(before.b, before.a), chord) / 2));
  if (after?.kind === 'line') smooth.push(Math.tan(turnBetween(chord, sub(after.b, after.a)) / 2));
  let next: TrackDocument | null = null;
  return dragging(start, {
    move(at) {
      const h = dot(sub(at.p, mid(a, b)), across);
      let bulge = clamp((2 * h) / c, -5, 5);
      let note = '';
      if (Math.abs(h) < at.near * 0.8) bulge = 0;
      else if (!at.mod) {
        const t = smooth.find((x) => Math.abs(x) > 0.01 && Math.abs(((x - bulge) * c) / 2) < at.near);
        if (t !== undefined) {
          bulge = t;
          note = 'Smooth';
        } else {
          const r = Math.max(Math.round(bulgeRadius(c, bulge)), c / 2);
          const root = Math.sqrt(Math.max(0, 4 * r * r - c * c));
          bulge = (Math.sign(bulge) * (Math.abs(bulge) <= 1 ? 2 * r - root : 2 * r + root)) / c;
        }
      }
      next = withShape(base, element.id, patchNode(shape, a.id, { bulge: bulge || undefined, out: undefined }));
      overlay({
        readout: { at: at.p, lines: bulge === 0 ? ['Straight'] : [`Radius ${text(bulgeRadius(c, bulge))}`, formatAngle(Math.abs(toDeg(4 * Math.atan(bulge)))), ...(note ? [note] : [])] },
      });
      showDraft(next);
    },
    end() { if (next) edit('Bend line', next); },
  });
}

// ── The tool ──────────────────────────────────────────────────────────────

export const pointsTool: Tool = {
  cursor: 'default',

  press(at, clicks) {
    const s = get();
    const element = editedShape(s);
    if (element) {
      const shape = shapeOf(element);
      const grip = gripNear(pointGrips(shape, s.nodes, s.view.scale), at.p, at.near);
      if (grip?.kind === 'node') {
        const had = s.nodes.has(grip.id);
        const next = at.shift ? new Set(had ? [...s.nodes].filter((x) => x !== grip.id) : [...s.nodes, grip.id]) : had ? s.nodes : new Set([grip.id]);
        set({ nodes: next });
        if (!next.has(grip.id)) return;
        return dragNodes(at, element, next, shape.nodes[nodeIndex(shape, grip.id)], () => { if (had && !at.shift) set({ nodes: new Set([grip.id]) }); });
      }
      if (grip?.kind === 'handle') return dragHandle(at, element, grip);
      if (grip?.kind === 'radius') return dragRadius(at, element, grip);
      if (grip?.kind === 'bend' && clicks < 2) return dragBend(at, element, grip.edge);

      const path = resolvePath(shape);
      const near = nearestOnPath(path, at.p);
      if (near && near.distance <= Math.max(at.near, element.type === 'path' ? (element.widthMm ?? currentDoc().line.widthMm) / 2 : 0)) {
        // Taking the line between two points moves both of them.
        const { nodeId } = sToAnchor(shape, near.s);
        const i = Math.min(nodeIndex(shape, nodeId), edgeCount(shape) - 1);
        const pair = new Set([shape.nodes[i].id, shape.nodes[(i + 1) % shape.nodes.length].id]);
        return dragNodes(at, element, pair, shape.nodes[i], () => {
          if (clicks !== 2) {
            set({ nodes: pair });
            return;
          }
          const { shape: after, nodeId: added } = insertNode(shape, near.s);
          edit('Add point', withShape(currentDoc(), element.id, after, true), { nodes: [added] });
        });
      }
    }
    const doc = currentDoc();
    const other = hitsAt(doc, at.p, at.near).map((h) => elementById(doc, h.id)!).find((e) => e.id !== element?.id);
    if (other && !(element?.type === 'path' && other.type === 'zone')) {
      select([other.id]);
      if (other.type !== 'path' && other.type !== 'zone') set({ tool: 'select' });
      return;
    }
    if (!element) {
      select([]);
      return;
    }
    const before = at.shift ? s.nodes : new Set<string>();
    return dragging(at, {
      move(now) {
        const box = boxBetween(at.p, now.p);
        const inside = shapeOf(element).nodes.filter((x) => x.x >= box.minX && x.x <= box.maxX && x.y >= box.minY && x.y <= box.maxY);
        set({ nodes: new Set([...before, ...inside.map((x) => x.id)]) });
        overlay({ box });
      },
      end() {},
      click() {
        if (get().nodes.size > 0) set({ nodes: new Set() });
        else { select([]); set({ tool: 'select' }); }
      },
    });
  },

  hover(at) {
    const s = get();
    const element = editedShape(s);
    const grip = element ? gripNear(pointGrips(shapeOf(element), s.nodes, s.view.scale), at.p, at.near) : null;
    setCursor(grip ? (grip.kind === 'radius' || grip.kind === 'bend' ? 'grab' : 'move') : 'default');
    const hovered = grip ? null : hitsAt(currentDoc(), at.p, at.near)[0]?.id ?? null;
    if (hovered !== s.hovered) set({ hovered });
  },
  leave() { set({ hovered: null }); },
  stop() { set({ hovered: null, nodes: new Set() }); },
};

export const tidyPoint = (p: Vec): Vec => ({ x: tidy(p.x), y: tidy(p.y) });
