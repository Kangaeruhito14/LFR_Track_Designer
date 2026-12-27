/** Markers, text and measurements as shapes. */
import type { DimensionElement, HexColor, InkColor, MarkerElement, TextElement, TrackDocument } from '../document/types';
import { poseOf } from '../document/paths';
import { type SceneNode, type TextNode, box, circle, frame, polygon, polyline } from './nodes';
import { type Vec, addScaled, clamp, dist, mid, right, sub, unit } from '../geometry/vec';
import { formatLength } from '../units';

export const inkColor = (doc: TrackDocument, color: InkColor): HexColor =>
  color === 'line' ? doc.line.color : color === 'board' ? doc.board.color : color;

/** The same direction, turned by half a circle when text would stand on its head. */
export function upright(angleDeg: number): number {
  const a = ((((angleDeg + 180) % 360) + 360) % 360) - 180;
  return a > 90 ? a - 180 : a <= -90 ? a + 180 : a;
}

/** Moves a baseline so that capitals are centred on the point. Capitals are 0.72 of the font size high. */
const centred = (p: Vec, rotation: number, sizeMm: number): Vec => {
  const a = (rotation * Math.PI) / 180;
  return { x: p.x - Math.sin(a) * 0.36 * sizeMm, y: p.y + Math.cos(a) * 0.36 * sizeMm };
};

export const labelSize = (marker: MarkerElement): number => clamp(marker.acrossMm * 0.35, 24, 48);

export function markerNodes(doc: TrackDocument, marker: MarkerElement): SceneNode[] {
  const pose = poseOf(doc, marker);
  if (!pose) return [];
  const color = inkColor(doc, marker.color);
  const { id, alongMm, acrossMm } = marker;
  const at = frame(pose.point, pose.heading);
  const nodes: SceneNode[] = [];

  if (marker.look === 'box') {
    nodes.push({ kind: 'shape', id, contours: [box(pose.point, pose.heading, alongMm, acrossMm)], fill: color });
  } else if (marker.look === 'ring') {
    const outer = Math.min(alongMm, acrossMm) / 2;
    const thick = outer * 0.3;
    nodes.push({ kind: 'shape', id, contours: [circle(pose.point, outer - thick / 2)], stroke: { color, widthMm: thick, join: 'round' } });
  } else {
    const [l, w] = [alongMm / 2, acrossMm / 2];
    const neck = l - Math.min(alongMm * 0.5, acrossMm * 0.9);
    nodes.push({
      kind: 'shape', id, fill: color,
      contours: [polygon([at(-l, -w * 0.4), at(neck, -w * 0.4), at(neck, -w), at(l, 0), at(neck, w), at(neck, w * 0.4), at(-l, w * 0.4)])],
    });
  }

  if (marker.label) {
    const sizeMm = labelSize(marker);
    const rotation = upright(pose.angleDeg);
    // Beside the marker, on the side away from the line.
    const side = marker.offsetMm < 0 ? -1 : 1;
    const p = centred(at(0, side * (acrossMm / 2 + sizeMm * 0.75)), rotation, sizeMm);
    nodes.push({ kind: 'text', id, x: p.x, y: p.y, rotation, text: marker.label, sizeMm, align: 'middle', bold: true, color });
  }
  return nodes;
}

export const textNode = (doc: TrackDocument, e: TextElement): TextNode => ({
  kind: 'text', id: e.id, x: e.x, y: e.y, rotation: e.rotation, text: e.text, sizeMm: e.sizeMm, align: e.align, bold: e.bold,
  color: inkColor(doc, e.color),
});

export const MEASURE_COLOR: HexColor = '#0891b2';

/** Text size and line weight for notes, so they stay readable on a small mat and on a large one. */
const noteScale = (doc: TrackDocument): number => clamp(Math.hypot(doc.board.widthMm, doc.board.heightMm) / 2700, 0.35, 4);

export function dimensionNodes(doc: TrackDocument, e: DimensionElement): SceneNode[] {
  const length = dist(e.a, e.b);
  if (length < 0.01) return [];
  const k = noteScale(doc);
  const along = unit(sub(e.b, e.a));
  const side = right(along);
  const a = addScaled(e.a, side, e.offsetMm);
  const b = addScaled(e.b, side, e.offsetMm);
  const beyond = Math.sign(e.offsetMm || 1) * 6 * k;
  const head = (tip: Vec, dir: number) => {
    const at = frame(tip, along);
    return polygon([tip, at(dir * 16 * k, -5 * k), at(dir * 16 * k, 5 * k)]);
  };
  const angle = (Math.atan2(along.y, along.x) * 180) / Math.PI;
  const rotation = upright(angle);
  const sizeMm = 26 * k;
  // Above the line as the text is read.
  const up = Math.abs(rotation - angle) < 1 ? -1 : 1;
  const p = centred(addScaled(mid(a, b), side, up * sizeMm * 0.75), rotation, sizeMm);
  const stroke = { color: MEASURE_COLOR, widthMm: 1.6 * k, join: 'miter' as const };
  return [
    {
      kind: 'shape', id: e.id, stroke,
      contours: [
        polyline([a, b]),
        ...(Math.abs(e.offsetMm) > 0.5 ? [polyline([e.a, addScaled(a, side, beyond)]), polyline([e.b, addScaled(b, side, beyond)])] : []),
      ],
    },
    { kind: 'shape', id: e.id, contours: [head(a, 1), head(b, -1)], fill: MEASURE_COLOR },
    { kind: 'text', id: e.id, x: p.x, y: p.y, rotation, text: formatLength(length, doc.displayUnit), sizeMm, align: 'middle', bold: true, color: MEASURE_COLOR },
  ];
}
