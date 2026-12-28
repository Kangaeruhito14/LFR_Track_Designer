/** Small things drawn on printed pages: rules, blocks, words and a bar to test the size with. */
import { line } from '../geometry/segment';
import type { Vec } from '../geometry/vec';
import { type Contour, type SceneNode, polygon, polyline } from '../scene/nodes';

export const INK = '#111827';
export const MUTED = '#4b5563';
/** Light enough that a line sensor does not mistake it for a line. */
export const FAINT = '#9ca3af';

export const rule = (a: Vec, b: Vec, widthMm = 0.2, color = INK): SceneNode => rules([{ segs: [line(a, b)], closed: false }], widthMm, color);

export const rules = (contours: readonly Contour[], widthMm = 0.2, color = INK): SceneNode =>
  ({ kind: 'shape', id: '', contours, stroke: { color, widthMm, join: 'miter' } });

export const rectangle = (x: number, y: number, w: number, h: number): Contour =>
  polygon([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]);

export const block = (x: number, y: number, w: number, h: number, fill: string, opacity = 1): SceneNode =>
  ({ kind: 'shape', id: '', contours: [rectangle(x, y, w, h)], fill, opacity });

export interface WordOptions {
  readonly bold?: boolean;
  readonly align?: 'start' | 'middle' | 'end';
  readonly rotation?: number;
  readonly color?: string;
}

/** Text whose baseline starts at x, y. */
export const words = (x: number, y: number, text: string, sizeMm: number, options: WordOptions = {}): SceneNode => ({
  kind: 'text', id: '', x, y, text, sizeMm, rotation: options.rotation ?? 0, align: options.align ?? 'start',
  bold: options.bold ?? false, color: options.color ?? INK,
});

/** A bar of exactly 100 mm. If it measures something else, the printer changed the size. */
export function testBar(x: number, y: number): SceneNode[] {
  const ticks = Array.from({ length: 11 }, (_, i) => polyline([{ x: x + i * 10, y }, { x: x + i * 10, y: y - (i % 5 === 0 ? 4 : 2.5) }]));
  return [
    rules([polyline([{ x, y }, { x: x + 100, y }]), ...ticks], 0.3),
    ...['0', '50', '100 mm'].map((text, i) => words(x + i * 50, y + 4, text, 3, { align: 'middle' })),
  ];
}

/** A bar that shows distances on the board, with a round length that fits the space. */
export function scaleBar(x: number, y: number, scale: number, roomMm: number): SceneNode[] {
  const round = [5000, 2000, 1000, 500, 200, 100, 50].find((v) => v * scale <= roomMm) ?? 50;
  const w = round * scale;
  return [
    ...Array.from({ length: 4 }, (_, i) => block(x + (i * w) / 4, y - 1.6, w / 4, 1.6, i % 2 === 0 ? INK : '#ffffff')),
    rules([rectangle(x, y - 1.6, w, 1.6)], 0.2),
    words(x, y + 3.6, '0', 2.8, { align: 'middle' }),
    words(x + w, y + 3.6, round >= 1000 ? `${round / 1000} m` : `${round} mm`, 2.8, { align: 'middle' }),
  ];
}
