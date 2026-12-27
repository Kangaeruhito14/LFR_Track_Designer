/** The small grips around a selection. The overlay draws them and the select tool finds them. */
import { boundsOf } from '@/core/document/bounds';
import { type AnchorPoint, resolveAnchor } from '@/core/document/paths';
import type { TrackDocument, TrackElement } from '@/core/document/types';
import * as B from '@/core/geometry/bounds';
import { pointAtS } from '@/core/geometry/path';
import { type Vec, addScaled, right, sub, unit } from '@/core/geometry/vec';
import type { IdSet } from '@/core/document/edit';

export type Handle =
  | { readonly kind: 'rotate'; readonly at: Vec }
  | { readonly kind: 'scale'; readonly at: Vec; readonly from: Vec; readonly corner: 'nw' | 'ne' | 'se' | 'sw' }
  | { readonly kind: 'span'; readonly at: Vec; readonly end: 'start' | 'end' }
  | { readonly kind: 'measure'; readonly at: Vec; readonly part: 'a' | 'b' | 'offset' };

export interface Grips {
  readonly box: B.Bounds;
  readonly handles: readonly Handle[];
}

/** Things that hang on a line move along it. They cannot be turned or scaled by hand. */
export const isAttached = (e: TrackElement): boolean => e.type === 'span' || ((e.type === 'marker' || e.type === 'prop') && e.place.on === 'path');

export const spanAt = (doc: TrackDocument, e: TrackElement): AnchorPoint | null => (e.type === 'span' ? resolveAnchor(doc, e.at) : null);

const ROTATE_PX = 26;

export function gripsOf(doc: TrackDocument, ids: IdSet, scale: number): Grips | null {
  if (ids.size === 0) return null;
  const box = boundsOf(doc, ids);
  if (B.isEmpty(box)) return null;
  const chosen = doc.elements.filter((e) => ids.has(e.id));
  const only = chosen.length === 1 ? chosen[0] : null;
  if (chosen.some((e) => e.locked)) return { box, handles: [] };

  if (only?.type === 'span') {
    const at = spanAt(doc, only);
    if (!at) return null;
    const { path } = at.path;
    const place = (s: number) => pointAtS(path, path.closed ? s : Math.min(Math.max(s, 0), path.length)).point;
    return { box, handles: [
      { kind: 'span', end: 'start', at: place(at.s - only.lengthMm / 2) },
      { kind: 'span', end: 'end', at: place(at.s + only.lengthMm / 2) },
    ] };
  }
  if (only?.type === 'dimension') {
    const side = right(unit(sub(only.b, only.a)));
    const middle = { x: (only.a.x + only.b.x) / 2, y: (only.a.y + only.b.y) / 2 };
    return { box, handles: [
      { kind: 'measure', part: 'a', at: only.a }, { kind: 'measure', part: 'b', at: only.b }, { kind: 'measure', part: 'offset', at: addScaled(middle, side, only.offsetMm) },
    ] };
  }
  if (chosen.every((e) => isAttached(e) || e.type === 'dimension')) return { box, handles: [] };

  const c = B.center(box);
  const handles: Handle[] = [{ kind: 'rotate', at: { x: c.x, y: box.minY - ROTATE_PX / scale } }];
  if (Math.max(B.width(box), B.height(box)) * scale > 24) {
    const [nw, ne, se, sw] = [{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY }, { x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY }];
    handles.push(
      { kind: 'scale', corner: 'nw', at: nw, from: se }, { kind: 'scale', corner: 'ne', at: ne, from: sw },
      { kind: 'scale', corner: 'se', at: se, from: nw }, { kind: 'scale', corner: 'sw', at: sw, from: ne },
    );
  }
  return { box, handles };
}

export function handleNear(grips: Grips | null, p: Vec, near: number): Handle | null {
  let best: { h: Handle; d: number } | null = null;
  for (const h of grips?.handles ?? []) {
    const d = Math.hypot(h.at.x - p.x, h.at.y - p.y);
    if (d <= near * 1.3 && (!best || d < best.d)) best = { h, d };
  }
  return best?.h ?? null;
}
