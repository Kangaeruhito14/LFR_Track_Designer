/** The thin lines that show what is selected or under the pointer, as SVG path data in millimetres. */
import { elementBounds } from '@/core/document/bounds';
import { pathsOf, poseOf, resolveAnchor } from '@/core/document/paths';
import type { TrackDocument, TrackElement } from '@/core/document/types';
import { pathData } from '@/core/export/svg';
import * as B from '@/core/geometry/bounds';
import { type ResolvedPath, resolvePath, slicePath } from '@/core/geometry/path';
import type { Segment } from '@/core/geometry/segment';
import { type Vec, add, rotate, toRad } from '@/core/geometry/vec';

const contour = (segs: readonly Segment[], closed: boolean): string => pathData([{ segs, closed }]);
export const centreLine = (path: ResolvedPath): string => contour(path.pieces.map((p) => p.seg), path.closed);

function box(centre: Vec, angleDeg: number, along: number, across: number): string {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => add(centre, rotate({ x: (x * along) / 2, y: (y * across) / 2 }, toRad(angleDeg))));
  return `M${corners.map((c) => `${c.x} ${c.y}`).join('L')}Z`;
}

export function outlineOf(doc: TrackDocument, e: TrackElement): string {
  switch (e.type) {
    case 'path':
    case 'component':
      return pathsOf(e, doc.line.widthMm).map((p) => centreLine(p.path)).join('');
    case 'zone':
      return centreLine(resolvePath(e.outline));
    case 'span': {
      const at = resolveAnchor(doc, e.at);
      return at ? contour(slicePath(at.path.path, at.s - e.lengthMm / 2, at.s + e.lengthMm / 2), false) : '';
    }
    case 'marker':
    case 'prop': {
      const pose = poseOf(doc, e);
      return pose ? box(pose.point, pose.angleDeg, e.alongMm, e.acrossMm) : '';
    }
    case 'image':
      return box(e, e.rotation, e.widthMm, e.heightMm);
    case 'text': {
      const flat = elementBounds(doc, { ...e, rotation: 0 });
      const c = B.center(flat);
      return box(add(e, rotate({ x: c.x - e.x, y: c.y - e.y }, toRad(e.rotation))), e.rotation, B.width(flat), B.height(flat));
    }
    case 'dimension':
      return `M${e.a.x} ${e.a.y}L${e.b.x} ${e.b.y}`;
  }
}
