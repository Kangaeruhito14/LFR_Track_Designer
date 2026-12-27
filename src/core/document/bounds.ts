/** How much room an element takes up on the board, line width included. */
import * as B from '../geometry/bounds';
import { resolvePath } from '../geometry/path';
import { type Vec, addScaled, right, rotate, toRad } from '../geometry/vec';
import { pathsOf, poseOf, resolveAnchor } from './paths';
import type { TrackDocument, TrackElement } from './types';

/** A rough width for text. Exact metrics are only needed for the PDF, which has its own table. */
export const textWidth = (text: string, sizeMm: number): number =>
  Math.max(...text.split('\n').map((line) => [...line].length), 1) * sizeMm * 0.58;

function box(centre: Vec, angleDeg: number, alongMm: number, acrossMm: number): B.Bounds {
  const a = toRad(angleDeg);
  return B.ofPoints(
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const q = rotate({ x: (i * alongMm) / 2, y: (j * acrossMm) / 2 }, a);
      return { x: centre.x + q.x, y: centre.y + q.y };
    }),
  );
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
      const w = textWidth(element.text, element.sizeMm);
      const lines = element.text.split('\n').length;
      const h = element.sizeMm * 1.25 * lines;
      const shift = element.align === 'start' ? w / 2 : element.align === 'end' ? -w / 2 : 0;
      const centre = rotate({ x: shift, y: h / 2 - element.sizeMm }, toRad(element.rotation));
      return box({ x: element.x + centre.x, y: element.y + centre.y }, element.rotation, w, h);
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
