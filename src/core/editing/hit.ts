/** Finds what is under the pointer, or inside a selection box. */
import { elementBounds } from '../document/bounds';
import { isVisible, pathsOf, poseOf, resolveAnchor } from '../document/paths';
import type { Id, TrackDocument, TrackElement } from '../document/types';
import * as B from '../geometry/bounds';
import { insideOutline } from '../geometry/intersect';
import { flattenPath, nearestOnPath, normalizeS, resolvePath } from '../geometry/path';
import { line, nearestOnSeg } from '../geometry/segment';
import { type Vec, addScaled, right, rotate, sub, toRad, unit } from '../geometry/vec';

export interface Hit {
  readonly id: Id;
  /** For lines: which one, and how far along it. */
  readonly pathId?: Id;
  readonly s?: number;
}

/** Small things win over large ones: a gap can be picked although the line and an area are under it too. */
const RANK: Readonly<Record<TrackElement['type'], number>> = {
  dimension: 5, prop: 4, text: 4, marker: 4, span: 3, path: 2, component: 2, zone: 1, image: 0,
};

/** Locked and hidden things cannot be picked on the board, only in the list. */
export function isPickable(doc: TrackDocument, element: TrackElement): boolean {
  return !element.locked && isVisible(doc, element) && !doc.layers.find((l) => l.id === element.layerId)?.locked;
}

function inBox(p: Vec, centre: Vec, angleDeg: number, alongMm: number, acrossMm: number, tolerance: number): boolean {
  const q = rotate(sub(p, centre), -toRad(angleDeg));
  return Math.abs(q.x) <= alongMm / 2 + tolerance && Math.abs(q.y) <= acrossMm / 2 + tolerance;
}

/** Distance from the pointer to the thing, or null when it is not under it. */
function reach(doc: TrackDocument, e: TrackElement, p: Vec, tolerance: number): (Hit & { distance: number }) | null {
  switch (e.type) {
    case 'path':
    case 'component': {
      let best: (Hit & { distance: number }) | null = null;
      for (const line of pathsOf(e, doc.line.widthMm)) {
        if (!B.contains(B.expand(line.path.bounds, line.widthMm / 2 + tolerance), p)) continue;
        const near = nearestOnPath(line.path, p);
        if (!near) continue;
        const distance = Math.max(0, near.distance - line.widthMm / 2);
        if (distance <= tolerance && (!best || distance < best.distance)) best = { id: e.id, pathId: line.id, s: near.s, distance };
      }
      return best;
    }
    case 'span': {
      const at = resolveAnchor(doc, e.at);
      const near = at && nearestOnPath(at.path.path, p);
      if (!at || !near) return null;
      const off = Math.abs(near.s - at.s);
      const along = at.path.path.closed ? Math.min(off, at.path.path.length - off) : off;
      const halfWidth = Math.max(at.path.widthMm, e.bandMm ?? 0, e.widthMm ?? 0) / 2;
      return along <= e.lengthMm / 2 && near.distance <= halfWidth + tolerance
        ? { id: e.id, pathId: at.path.id, s: normalizeS(at.path.path, near.s), distance: 0 } : null;
    }
    case 'marker':
    case 'prop': {
      const pose = poseOf(doc, e);
      return pose && inBox(p, pose.point, pose.angleDeg, e.alongMm, e.acrossMm, tolerance / 2) ? { id: e.id, distance: 0 } : null;
    }
    case 'zone': {
      const outline = flattenPath(resolvePath(e.outline)).points;
      return insideOutline(outline, p) ? { id: e.id, distance: 0 } : null;
    }
    case 'image':
      return inBox(p, e, e.rotation, e.widthMm, e.heightMm, 0) ? { id: e.id, distance: 0 } : null;
    case 'text': {
      const flat = elementBounds(doc, { ...e, rotation: 0 });
      return B.contains(B.expand(flat, tolerance / 2), addScaled(e, rotate(sub(p, e), -toRad(e.rotation)), 1)) ? { id: e.id, distance: 0 } : null;
    }
    case 'dimension': {
      const side = right(unit(sub(e.b, e.a)));
      const near = nearestOnSeg(line(addScaled(e.a, side, e.offsetMm), addScaled(e.b, side, e.offsetMm)), p);
      return near.distance <= tolerance ? { id: e.id, distance: near.distance } : null;
    }
  }
}

/** Everything under the pointer, the one a person most likely means first. */
export function hitsAt(
  doc: TrackDocument, p: Vec, toleranceMm: number, accepts: (e: TrackElement) => boolean = (e) => isPickable(doc, e),
): Hit[] {
  const layer = new Map(doc.layers.map((l, i) => [l.id, i]));
  const found: { hit: Hit; distance: number; rank: number; layer: number; index: number }[] = [];
  doc.elements.forEach((e, index) => {
    if (!accepts(e)) return;
    const hit = reach(doc, e, p, toleranceMm);
    if (!hit) return;
    const { distance, ...rest } = hit;
    found.push({ hit: rest, distance, rank: RANK[e.type], layer: layer.get(e.layerId) ?? 0, index });
  });
  return found
    .sort((a, b) => b.rank - a.rank || a.distance - b.distance || b.layer - a.layer || b.index - a.index)
    .map((f) => f.hit);
}

export const hitAt = (doc: TrackDocument, p: Vec, toleranceMm: number): Hit | null => hitsAt(doc, p, toleranceMm)[0] ?? null;

/** Liang and Barsky's test: does the piece from a to b pass through the box? */
function crossesBox(box: B.Bounds, a: Vec, b: Vec): boolean {
  const d = sub(b, a);
  let [from, to] = [0, 1];
  for (const [step, room] of [[-d.x, a.x - box.minX], [d.x, box.maxX - a.x], [-d.y, a.y - box.minY], [d.y, box.maxY - a.y]]) {
    if (step === 0) {
      if (room < 0) return false;
    } else if (step < 0) from = Math.max(from, room / step);
    else to = Math.min(to, room / step);
  }
  return from <= to;
}

/**
 * What a selection box catches. Lines and small things only have to be touched. Areas and photos
 * have to be inside completely, or every box drawn over them would catch them.
 */
export function elementsIn(doc: TrackDocument, box: B.Bounds): Id[] {
  return doc.elements.filter((e) => {
    if (!isPickable(doc, e)) return false;
    if (e.type === 'path' || e.type === 'component') {
      return pathsOf(e, doc.line.widthMm).some((line) => {
        const reachable = B.expand(box, line.widthMm / 2);
        return B.overlaps(reachable, line.path.bounds) && line.poly.points.some((p, i, all) => i > 0 && crossesBox(reachable, all[i - 1], p));
      });
    }
    const own = elementBounds(doc, e);
    if (B.isEmpty(own)) return false;
    return e.type === 'zone' || e.type === 'image' ? B.containsBounds(box, own) : B.overlaps(box, own);
  }).map((e) => e.id);
}
