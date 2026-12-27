/** Physical objects: drawn from above on screen, or only as marks that show where to put them. */
import type { PropElement, TrackDocument } from '../document/types';
import { poseOf } from '../document/paths';
import { type SceneNode, box, circle, frame, polyline } from './nodes';

const BODY = '#64748b';
const EDGE = '#334155';
const EDGE_MM = 3;

export function propNodes(doc: TrackDocument, prop: PropElement): SceneNode[] {
  const pose = poseOf(doc, prop);
  if (!pose) return [];
  const { id, alongMm, acrossMm } = prop;
  const at = frame(pose.point, pose.heading);
  const [l, w] = [alongMm / 2, acrossMm / 2];
  const outline = box(pose.point, pose.heading, alongMm, acrossMm);
  const edge = { color: EDGE, widthMm: EDGE_MM, join: 'miter' as const };
  /** An arrow head across the deck that points up the slope. */
  const chevron = (from: number, dir: number) => polyline([at(from, -w * 0.45), at(from + dir * w * 0.45, 0), at(from, w * 0.45)]);

  switch (prop.kind) {
    case 'obstacle':
      return [
        { kind: 'shape', id, contours: [outline], fill: BODY, stroke: edge },
        { kind: 'shape', id, contours: [polyline([at(-l, -w), at(l, w)]), polyline([at(-l, w), at(l, -w)])], stroke: { ...edge, widthMm: 2 }, opacity: 0.6 },
      ];
    case 'cylinder':
      return [
        { kind: 'shape', id, contours: [circle(pose.point, l)], fill: BODY, stroke: edge },
        { kind: 'shape', id, contours: [circle(pose.point, l * 0.4)], stroke: { ...edge, widthMm: 2 } },
      ];
    case 'bridge':
      return [
        { kind: 'shape', id, contours: [outline], fill: BODY, opacity: 0.28 },
        { kind: 'shape', id, contours: [polyline([at(-l, -w), at(l, -w)]), polyline([at(-l, w), at(l, w)])], stroke: { ...edge, widthMm: 10 } },
        { kind: 'shape', id, contours: [chevron(-l * 0.92, 1), chevron(l * 0.92, -1)], stroke: edge },
      ];
    case 'ramp':
      return [
        { kind: 'shape', id, contours: [outline], fill: BODY, opacity: 0.28 },
        { kind: 'shape', id, contours: [outline, polyline([at(0, -w), at(0, w)])], stroke: edge },
        { kind: 'shape', id, contours: [chevron(-l * 0.7, 1), chevron(l * 0.7, -1)], stroke: edge },
      ];
    case 'seesaw':
      return [
        { kind: 'shape', id, contours: [outline], fill: BODY, opacity: 0.28 },
        { kind: 'shape', id, contours: [outline], stroke: edge },
        { kind: 'shape', id, contours: [polyline([at(0, -w - 12), at(0, w + 12)])], stroke: { ...edge, widthMm: 9 } },
      ];
    case 'bump':
      return [{ kind: 'shape', id, contours: [outline], fill: '#e2e8f0', stroke: edge }];
  }
}

/** Thin grey, so that no line sensor mistakes it for a line. */
const MARK = { color: '#9ca3af', widthMm: 1, join: 'miter' as const };

/** Small corners that show where an object belongs. Printed on the mat instead of the object. */
export function placementNodes(doc: TrackDocument, prop: PropElement): SceneNode[] {
  const pose = poseOf(doc, prop);
  if (!pose) return [];
  if (prop.kind === 'cylinder') return [{ kind: 'shape', id: prop.id, contours: [circle(pose.point, prop.alongMm / 2)], stroke: MARK }];
  const at = frame(pose.point, pose.heading);
  const [l, w] = [prop.alongMm / 2, prop.acrossMm / 2];
  const arm = Math.min(12, l, w);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) =>
    polyline([at(i * (l - arm), j * w), at(i * l, j * w), at(i * l, j * (w - arm))]));
  return [{ kind: 'shape', id: prop.id, contours: corners, stroke: MARK }];
}
