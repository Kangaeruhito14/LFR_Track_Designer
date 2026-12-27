import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '@/templates';
import { add, board, component, gap, line, marker, node, path, withElements } from '../../../tests/support/build';
import type { TrackDocument, ZoneElement } from '../document/types';
import { cross } from '../geometry/vec';
import { luminance } from '../color';
import { brightnessOf, scan } from '../raster';
import { buildScene } from '../scene/build';
import { type Outline, outlinesOf } from './outline';

const area = (o: Outline): number => o.loops.reduce((sum, l) => sum + l.reduce((s, p, i) => s + cross(p, l[(i + 1) % l.length]), 0) / 2, 0);
const outlines = (doc: TrackDocument) => outlinesOf(buildScene(doc, { print: true }))!;

/** Paints the outlines and counts the pixels that look different from the picture itself. */
function differences(doc: TrackDocument, pxPerMm: number): number {
  const scene = buildScene(doc, { print: true });
  const map = brightnessOf(scene, pxPerMm);
  const { width, height } = map;
  const again = new Float32Array(width * height).fill(luminance(scene.background));
  for (const { color, loops } of outlines(doc)) {
    const value = luminance(color);
    scan(loops, width, height, pxPerMm, (y, x0, x1, cover) => {
      for (let x = x0; x <= x1; x++) again[y * width + x] += (value - luminance(scene.background)) * Math.min(1, cover[x]);
    });
  }
  return again.reduce((n, v, i) => n + (Math.abs(v - map.data[i]) > 0.25 ? 1 : 0), 0);
}

describe('outlines for cutters', () => {
  it('go round a single line exactly', () => {
    const [black] = outlines(withElements(board(1000, 500), line('a', [[100, 200], [900, 200]])));
    expect(black.color).toBe('#000000');
    expect(black.loops).toHaveLength(1);
    expect(black.loops[0]).toHaveLength(4);
    expect(area(black)).toBeCloseTo(800 * 20, 6);
  });

  it('are one shape where lines cross, with holes where they enclose something', () => {
    const cross = outlines(withElements(board(1000, 1000), line('a', [[100, 500], [900, 500]]), line('b', [[500, 100], [500, 900]])))[0];
    expect(cross.loops).toHaveLength(1);
    expect(cross.loops[0]).toHaveLength(12);
    expect(area(cross)).toBeCloseTo(2 * 800 * 20 - 400, 6);
    const ring = outlines(withElements(board(1000, 1000), component('c', 'circle', 500, 500, { radius: 200 })))[0];
    expect(ring.loops).toHaveLength(2);
    expect(area(ring)).toBeCloseTo(Math.PI * (210 ** 2 - 190 ** 2), -2);
  });

  it('stop at a gap and at the end of the board', () => {
    const parts = outlines(add(withElements(board(1000, 500), line('a', [[100, 200], [900, 200]])), (d) => gap(d, 'g', 'a', 400, 100)))[0];
    expect(parts.loops).toHaveLength(2);
    expect(area(parts)).toBeCloseTo(700 * 20, 6);
    const over = outlines(withElements(board(1000, 500), line('a', [[100, 200], [1300, 200]])))[0];
    expect(area(over)).toBeCloseTo(900 * 20, 6);
  });

  it('keep the light line inside a dark area as a hole, and give every colour its own shape', () => {
    const dark: ZoneElement = {
      id: 'z', type: 'zone', layerId: 'track', fill: 'line', flipsLine: true,
      outline: { closed: true, nodes: [node('a', 400, 100), node('b', 700, 100), node('c', 700, 300), node('d', 400, 300)] },
    };
    const doc = add(withElements(board(1000, 500), line('a', [[100, 200], [900, 200]]), dark), (d) => marker(d, 'm', 'turn', 'a', 100, { alongMm: 25, acrossMm: 25, offsetMm: 40, color: '#00a651' }));
    const found = outlines(doc);
    const of = (color: string) => found.find((o) => o.color === color)!;
    expect(area(of('#000000'))).toBeCloseTo(500 * 20 + 300 * 200 - 300 * 20, 5);
    expect(area(of('#00a651'))).toBeCloseTo(25 * 25, 6);
  });

  it('look the same as the picture for bends tighter than the line, sharp tips and free curves', () => {
    const doc = withElements(board(1000, 1000), path('p', [
      node('a', 150, 700), node('b', 330, 90, { radius: 4 }), node('c', 470, 330), node('d', 500, 70), node('e', 700, 420, { bulge: -0.8 }),
      node('f', 820, 160, { out: { x: 60, y: -260 } }), node('g', 900, 600, { in: { x: 40, y: -300 } }), node('h', 120, 480),
    ]), component('z', 'zigzag', 300, 850), component('s', 'spiral', 650, 780, { halves: 4, spacing: 60 }));
    expect(differences(doc, 2)).toBe(0);
  });

  it.each(TEMPLATES.map((t) => [t.id, t] as const))('look the same as the picture: %s', (_, template) => {
    expect(differences(template.build(), 1)).toBe(0);
  });
});
