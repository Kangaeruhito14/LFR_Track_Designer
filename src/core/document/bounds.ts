/** How much room an element takes up on the board, line width included. */
import * as B from '../geometry/bounds';
import { resolvePath } from '../geometry/path';
import { type Vec, addScaled, right, rotate, toRad } from '../geometry/vec';
import { LINE_HEIGHT, textWidth } from '../text';
import { pathsOf, poseOf, resolveAnchor } from './paths';
import type { TextElement, TrackDocument, TrackElement } from './types';

function box(centre: Vec, angleDeg: number, alongMm: number, acrossMm: number): B.Bounds {
  const a = toRad(angleDeg);
  return B.ofPoints(
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const q = rotate({ x: (i * alongMm) / 2, y: (j * acrossMm) / 2 }, a);
      return { x: centre.x + q.x, y: centre.y + q.y };
    }),
  );
}

/** The room that words take. Their own x and y are where the first line starts, ends or has its middle. */
export function textRoom(e: TextElement): { readonly middle: Vec; readonly w: number; readonly h: number } {
  const w = Math.max(textWidth(e.text, e.sizeMm, e.bold), e.sizeMm * 0.3);
  const h = e.sizeMm * LINE_HEIGHT * e.text.split('\n').length;
  const shift = e.align === 'start' ? w / 2 : e.align === 'end' ? -w / 2 : 0;
  const middle = rotate({ x: shift, y: h / 2 - e.sizeMm }, toRad(e.rotation));
  return { middle: { x: e.x + middle.x, y: e.y + middle.y }, w, h };
}

export function elementBounds(doc: TrackDocument, element: TrackElement): B.Bounds {
  switch (element.type) {
    case 'path':
    case 'component':
      return pathsOf(element, doc.line.widthMm).reduce(
        (b, p) => (B.isEmpty(p.path.bounds) ? b : B.union(b, B.expand(p.path.bounds, p.widthMm / 2))), B.EMPTY,
      );
    case 'zone':
      return resolvePath(element.outline).bounds;
    case 'marker':
    case 'prop': {
      const pose = poseOf(doc, element);
      return pose ? box(pose.point, pose.angleDeg, element.alongMm, element.acrossMm) : B.EMPTY;
    }
    case 'span': {
      const at = resolveAnchor(doc, element.at);
      return at ? B.expand(B.ofPoints([at.point]), Math.max(element.lengthMm / 2, at.path.widthMm)) : B.EMPTY;
    }
    case 'text': {
      const { middle, w, h } = textRoom(element);
      return box(middle, element.rotation, w, h);
    }
    case 'image':
      return box(element, element.rotation, element.widthMm, element.heightMm);
    case 'dimension': {
      const d = { x: element.b.x - element.a.x, y: element.b.y - element.a.y };
      const l = Math.hypot(d.x, d.y) || 1;
      const side = right({ x: d.x / l, y: d.y / l });
      return B.ofPoints([
        element.a, element.b, addScaled(element.a, side, element.offsetMm), addScaled(element.b, side, element.offsetMm),
      ]);
    }
  }
}

export function boundsOf(doc: TrackDocument, ids: ReadonlySet<string>): B.Bounds {
  return doc.elements.reduce((b, e) => {
    if (!ids.has(e.id)) return b;
    const own = elementBounds(doc, e);
    return B.isEmpty(own) ? b : B.union(b, own);
  }, B.EMPTY);
}

export const boundsOfAll = (doc: TrackDocument): B.Bounds => boundsOf(doc, new Set(doc.elements.map((e) => e.id)));
