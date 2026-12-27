import { describe, expect, it } from 'vitest';
import { add, board, component, gap, line, marker, node, path, prop, withElements } from '../../../tests/support/build';
import { anchorAt, findPath } from '../document/paths';
import type { SpanElement, TrackDocument, ZoneElement } from '../document/types';
import { brightnessOf } from '../raster';
import { textWidth } from '../text';
import { buildScene } from './build';
import { inkOf } from './ink';
import { upright } from './marks';
import type { SceneNode, ShapeNode } from './nodes';

const span = (doc: TrackDocument, id: string, kind: SpanElement['kind'], s: number, lengthMm: number, extra: Partial<SpanElement> = {}): SpanElement =>
  ({ ...gap(doc, id, 'a', s, lengthMm), kind, ...extra });
const straight = () => withElements(board(1200, 400), line('a', [[100, 200], [1100, 200]]));
const ink = (doc: TrackDocument, id = 'a') => inkOf(doc, findPath(doc, id)!).map((s) => [s.s0, s.s1].map((v) => Math.round(v * 1000) / 1000));
/** Brightness at a place: 0 for the line, 1 for the board. */
const look = (doc: TrackDocument, options = {}) => {
  const map = brightnessOf(buildScene(doc, options), 1);
  return (x: number, y: number) => Math.round(map.at(x, y) * 100) / 100;
};
const shapes = (nodes: readonly SceneNode[], id: string) => nodes.filter((n): n is ShapeNode => n.kind === 'shape' && n.id === id);

describe('ink along a line', () => {
  it('is one piece without spans', () => {
    expect(ink(straight())).toEqual([[0, 1000]]);
  });

  it('leaves out a gap exactly', () => {
    expect(ink(add(straight(), (d) => gap(d, 'g', 'a', 500, 100)))).toEqual([[0, 450], [550, 1000]]);
  });

  it('makes dashes of exact length and centres them', () => {
    const doc = add(straight(), (d) => span(d, 'd', 'dash', 500, 230, { dash: { onMm: 40, offMm: 20 } }));
    // 3 dashes and 4 gaps are 200 mm long. The other 30 mm go to the solid line on both sides.
    expect(ink(doc)).toEqual([[0, 400], [420, 460], [480, 520], [540, 580], [600, 1000]]);
  });

  it('dashes a whole line, and fits whole dashes on a lap', () => {
    const open = withElements(board(), line('a', [[0, 0], [250, 0]], false, { dash: { onMm: 60, offMm: 40 } }));
    expect(ink(open)).toEqual([[0, 60], [100, 160], [200, 250]]);
    const lap = withElements(board(), line('a', [[0, 0], [260, 0], [260, 260], [0, 260]], true, { dash: { onMm: 60, offMm: 40 } }));
    const pieces = ink(lap);
    expect(pieces).toHaveLength(10);
    expect(pieces[9][1]).toBeLessThan(1040);
  });

  it('carries a gap over the start of a lap', () => {
    const lap = () => withElements(board(), line('a', [[0, 0], [250, 0], [250, 250], [0, 250]], true));
    expect(ink(add(lap(), (d) => gap(d, 'g', 'a', 0, 100)))).toEqual([[50, 950]]);
    expect(ink(add(lap(), (d) => gap(d, 'g', 'a', 500, 100)))).toEqual([[550, 1450]]);
  });

  it('keeps a gap inside dashes and inside an inverted stretch', () => {
    const doc = add(straight(), (d) => gap(d, 'g', 'a', 500, 50), (d) => span(d, 'i', 'invert', 500, 300, { bandMm: 100 }));
    const pieces = inkOf(doc, findPath(doc, 'a')!);
    expect(pieces.map((p) => [p.s0, p.s1, p.widthMm, p.bandMm])).toEqual([
      [0, 350, 20, undefined], [350, 475, 20, 100], [475, 525, 0, 100], [525, 650, 20, 100], [650, 1000, 20, undefined],
    ]);
  });
});

describe('the picture', () => {
  it('draws a line at its true width', () => {
    const at = look(straight());
    expect([at(600, 200), at(600, 191), at(600, 188), at(600, 212)]).toEqual([0, 0, 1, 1]);
  });

  it('shows a gap, a wide stretch and an inverted stretch', () => {
    const doc = add(straight(), (d) => gap(d, 'g', 'a', 100, 60), (d) => span(d, 'w', 'width', 400, 100, { widthMm: 40 }),
      (d) => span(d, 'i', 'invert', 800, 200, { bandMm: 100 }));
    const at = look(doc);
    expect(at(200, 200)).toBe(1);
    expect([at(500, 184), at(500, 175)]).toEqual([0, 1]);
    expect([at(900, 200), at(900, 160), at(900, 140)]).toEqual([1, 0, 1]);
  });

  it('turns the line light inside an area, and only there', () => {
    const zone: ZoneElement = {
      id: 'z', type: 'zone', layerId: 'track', fill: 'line', flipsLine: true,
      outline: { closed: true, nodes: [node('a', 400, 100), node('b', 700, 100), node('c', 700, 300), node('d', 400, 300)] },
    };
    const at = look(withElements(straight(), zone));
    expect([at(550, 200), at(550, 130), at(300, 200), at(300, 130), at(800, 200)]).toEqual([1, 0, 0, 1, 0]);
  });

  it('paints markers over lines, whatever order they were drawn in', () => {
    let doc = add(straight(), (d) => marker(d, 'm', 'mark', 'a', 500, { color: 'board', alongMm: 40, acrossMm: 40 }));
    doc = { ...doc, elements: [...doc.elements].reverse() };
    expect(look(doc)(600, 200)).toBe(1);
  });

  it('closes sharp corners to a point, and rounds them when asked', () => {
    const vee = (join: 'sharp' | 'round') => look(withElements(board(600, 600), line('a', [[100, 500], [300, 100], [500, 500]], false, { join })));
    // The tip of the ink is 22 mm above the corner of the line.
    expect(vee('sharp')(300, 82)).toBeLessThan(0.2);
    expect(vee('round')(300, 82)).toBe(1);
    expect(vee('round')(300, 93)).toBeLessThan(0.2);
  });

  it('ends lines flat, square or round', () => {
    const end = (cap: 'flat' | 'square' | 'round') => look(withElements(board(600, 600), line('a', [[100, 300], [300, 300]], false, { cap })));
    expect([end('flat')(307, 300), end('square')(307, 293), end('round')(307, 300), end('round')(310, 291)]).toEqual([1, 0, 0, 1]);
  });

  it('keeps the shapes of lines that did not change, so that only the others are redrawn', () => {
    const doc = add(withElements(board(1200, 400), line('a', [[100, 100], [1100, 100]]), line('b', [[100, 300], [1100, 300]])), (d) => gap(d, 'g', 'a', 500, 100));
    const [a, b] = ['a', 'b'].map((id) => shapes(buildScene(doc).nodes, id)[0]);
    const moved: TrackDocument = { ...doc, elements: doc.elements.map((e) => (e.id === 'b' ? { ...line('b', [[100, 320], [1100, 320]]) } : e)) };
    expect(shapes(buildScene(moved).nodes, 'a')[0]).toBe(a);
    expect(shapes(buildScene(moved).nodes, 'b')[0]).not.toBe(b);
    const wider: TrackDocument = { ...doc, elements: doc.elements.map((e) => (e.id === 'g' && e.type === 'span' ? { ...e, lengthMm: 200 } : e)) };
    expect(shapes(buildScene(wider).nodes, 'a')[0]).not.toBe(a);
    expect(shapes(buildScene(wider).nodes, 'b')[0]).toBe(b);
    const red: TrackDocument = { ...doc, line: { ...doc.line, color: '#ff0000' } };
    expect(shapes(buildScene(red).nodes, 'b')[0].stroke?.color).toBe('#ff0000');
  });

  it('draws a closed lap without a seam', () => {
    const at = look(withElements(board(1000, 1000), component('c', 'circle', 500, 500, { radius: 300 })));
    for (let a = 0; a < 360; a += 7) {
      const [x, y] = [500 + 300 * Math.cos((a * Math.PI) / 180), 500 + 300 * Math.sin((a * Math.PI) / 180)];
      expect(at(x, y)).toBeLessThan(0.01);
    }
  });
});

describe('print', () => {
  const doc = () => add(withElements(straight(), { id: 'n', type: 'dimension', layerId: 'notes', a: { x: 100, y: 300 }, b: { x: 1100, y: 300 }, offsetMm: 0 }),
    (d) => prop(d, 'p', 'ramp', 'a', 500), (d) => marker(d, 's', 'start', 'a', 0, { label: 'START' }));

  it('leaves out layers that do not print and objects', () => {
    const screen = buildScene(doc()).nodes;
    const print = buildScene(doc(), { print: true }).nodes;
    expect(screen.some((n) => n.id === 'n')).toBe(true);
    expect(print.some((n) => n.id === 'n')).toBe(false);
    expect(shapes(print, 'p')).toHaveLength(1);
    expect(shapes(print, 'p')[0].stroke?.widthMm).toBe(1);
    expect(buildScene(doc(), { print: true, placementMarks: false }).nodes.some((n) => n.id === 'p')).toBe(false);
  });

  it('leaves out hidden things everywhere', () => {
    const hidden = { ...doc(), layers: doc().layers.map((l) => (l.id === 'track' ? { ...l, visible: false } : l)) };
    expect(buildScene(hidden).nodes.some((n) => n.id === 'a')).toBe(false);
  });
});

describe('text', () => {
  it('is never upside down', () => {
    expect([0, 90, 91, 180, 270, -90, -45, 359].map(upright)).toEqual([0, 90, -89, 0, 90, 90, -45, -1]);
  });

  it('has the widths of Helvetica', () => {
    expect(textWidth('START', 100)).toBeCloseTo(66.7 + 61.1 + 66.7 + 72.2 + 61.1, 6);
    expect(textWidth('iii\nWWW', 10, true)).toBeCloseTo(28.32, 6);
    expect(textWidth('é', 100)).toBeCloseTo(55.6, 6);
  });
});

it('draws every component and marker without failing', () => {
  let doc = withElements(board(4000, 3000), path('a', [node('x', 100, 100), node('y', 900, 100)]));
  for (const kind of ['start', 'finish', 'startFinish', 'checkpoint', 'turn', 'corner', 'mark', 'arrow'] as const) {
    doc = add(doc, (d) => marker(d, kind, kind, 'a', 300, { look: kind === 'arrow' ? 'arrow' : 'ring', label: 'A' }));
  }
  for (const kind of ['obstacle', 'cylinder', 'bridge', 'ramp', 'seesaw', 'bump'] as const) doc = add(doc, (d) => prop(d, `p-${kind}`, kind, 'a', 400));
  doc = add(doc, () => ({ id: 'w', type: 'span', layerId: 'track', kind: 'dash', at: anchorAt(findPath(doc, 'a')!, 600), lengthMm: 100 }));
  expect(buildScene(doc).nodes.length).toBeGreaterThan(30);
});
