import { describe, expect, it } from 'vitest';
import { add, board, component, gap, line, marker, node, withElements } from '../../../tests/support/build';
import type { ImageElement, TextElement, ZoneElement } from '../document/types';
import { transformElement } from '../document/edit';
import { elementBounds } from '../document/bounds';
import * as B from '../geometry/bounds';
import { findRoute } from '../topology/route';
import { endsOf, fitEnds, freeEnds } from './ends';
import { elementsIn, hitsAt } from './hit';
import { snapDirection, snapMove, snapPoint, snapTargets } from './snap';

const zone: ZoneElement = {
  id: 'z', type: 'zone', layerId: 'track', fill: 'line', flipsLine: true,
  outline: { closed: true, nodes: [node('a', 200, 100), node('b', 800, 100), node('c', 800, 300), node('d', 200, 300)] },
};
const settings = { gridMm: 10, things: true };
/** What a click selects. */
const hitAt = (...where: Parameters<typeof hitsAt>) => hitsAt(...where)[0] ?? null;

describe('what is under the pointer', () => {
  const doc = add(withElements(board(), zone, line('a', [[100, 200], [1100, 200]])), (d) => gap(d, 'g', 'a', 400, 100), (d) => marker(d, 's', 'start', 'a', 0));

  it('is the smallest thing first', () => {
    expect(hitsAt(doc, { x: 500, y: 205 }, 5).map((h) => h.id)).toEqual(['g', 'a', 'z']);
    expect(hitAt(doc, { x: 110, y: 200 }, 5)!.id).toBe('s');
    expect(hitAt(doc, { x: 600, y: 280 }, 5)!.id).toBe('z');
    expect(hitAt(doc, { x: 1000, y: 280 }, 5)).toBeNull();
  });

  it('is a line within its width and the tolerance, with the place along it', () => {
    expect(hitAt(doc, { x: 900, y: 214 }, 5)).toEqual({ id: 'a', pathId: 'a', s: 800 });
    expect(hitAt(doc, { x: 900, y: 216 }, 5)).toBeNull();
  });

  it('is never something hidden or locked', () => {
    const locked = { ...doc, elements: doc.elements.map((e) => (e.id === 'a' ? { ...e, locked: true } : e)) };
    expect(hitsAt(locked, { x: 900, y: 200 }, 5)).toEqual([]);
    const layer = { ...doc, layers: doc.layers.map((l) => (l.id === 'track' ? { ...l, locked: true } : l)) };
    expect(hitsAt(layer, { x: 500, y: 200 }, 5)).toEqual([]);
  });

  it('is turned text and turned pictures, not the box around them', () => {
    const text: TextElement = { id: 't', type: 'text', layerId: 'markings', x: 500, y: 500, rotation: 90, text: 'FINISH LINE', sizeMm: 50, align: 'start', bold: false, color: 'line' };
    const image: ImageElement = { id: 'i', type: 'image', layerId: 'notes', assetId: 'x', x: 1500, y: 1000, widthMm: 1000, heightMm: 10, rotation: 45, opacity: 1 };
    const d = withElements(board(), text, image);
    expect(hitAt(d, { x: 515, y: 600 }, 5)!.id).toBe('t');
    expect(hitAt(d, { x: 600, y: 485 }, 5)).toBeNull();
    expect(hitAt(d, { x: 1600, y: 1100 }, 5)!.id).toBe('i');
    expect(hitAt(d, { x: 1600, y: 900 }, 5)).toBeNull();
  });
});

describe('a selection box', () => {
  const doc = withElements(board(), zone, line('a', [[100, 200], [1100, 200]]), component('c', 'circle', 1500, 1000, { radius: 300 }));

  it('catches lines it touches, and areas only when they are inside', () => {
    expect(elementsIn(doc, B.rect(500, 150, 100, 100))).toEqual(['a']);
    expect(elementsIn(doc, B.rect(150, 50, 800, 400))).toEqual(['z', 'a']);
  });

  it('does not catch a ring when it is drawn in the empty middle', () => {
    expect(elementsIn(doc, B.rect(1450, 950, 100, 100))).toEqual([]);
    expect(elementsIn(doc, B.rect(1450, 650, 100, 100))).toEqual(['c']);
  });
});

describe('open ends', () => {
  it('are those that touch nothing', () => {
    const doc = withElements(board(), line('a', [[100, 200], [500, 200]]), line('b', [[500, 200], [900, 600]]), line('c', [[300, 500], [300, 200]]));
    expect(freeEnds(doc).map((e) => `${e.elementId} ${e.end}`)).toEqual(['a start', 'b end', 'c start']);
  });

  it('point away from their line', () => {
    const [start, end] = endsOf(board(), line('a', [[100, 200], [500, 200]]));
    expect([start.heading.x, end.heading.x]).toEqual([-1, 1]);
  });

  it('make a new piece continue the line without a corner', () => {
    let doc = withElements(board(), line('a', [[200, 1000], [700, 500]]));
    const bend = component('b', 'bend', 690, 520, { radius: 200, angle: 90 });
    const fit = fitEnds(endsOf(doc, bend), freeEnds(doc), 100, true)!;
    expect(fit.fixed).toMatchObject({ elementId: 'a', end: 'end' });
    doc = withElements(doc, transformElement(bend, fit.move));
    doc = add(doc, (d) => marker(d, 's', 'start', 'a', 0), (d) => marker(d, 'f', 'finish', 'b/0', 314));
    expect(freeEnds(doc)).toHaveLength(2);
    expect(findRoute(doc).status).toBe('reached');
    const joined = endsOf(doc, doc.elements[1]).find((e) => Math.hypot(e.point.x - 700, e.point.y - 500) < 1e-6)!;
    expect(joined.heading.x).toBeCloseTo(-Math.SQRT1_2, 9);
  });

  it('are only found within reach', () => {
    const doc = withElements(board(), line('a', [[200, 1000], [700, 500]]));
    expect(fitEnds(endsOf(doc, component('b', 'straight', 900, 500)), freeEnds(doc), 100, true)).toBeNull();
  });
});

describe('snapping a point', () => {
  const doc = withElements(board(), line('a', [[103, 207], [1100, 207]]));
  const targets = snapTargets(doc, settings);

  it('prefers ends, then lines, then alignment, then the grid', () => {
    expect(snapPoint({ x: 1105, y: 210 }, targets, 10)).toMatchObject({ kind: 'end', point: { x: 1100, y: 207 } });
    const onLine = snapPoint({ x: 604, y: 212 }, targets, 10);
    expect(onLine).toMatchObject({ kind: 'line', point: { x: 604, y: 207 }, on: { pathId: 'a' } });
    expect(onLine.on!.s).toBeCloseTo(501, 9);
    expect(snapPoint({ x: 106, y: 604 }, targets, 10)).toMatchObject({ kind: 'align', point: { x: 103, y: 600 } });
    expect(snapPoint({ x: 604, y: 804 }, targets, 10)).toMatchObject({ kind: 'grid', point: { x: 600, y: 800 } });
  });

  it('gives nothing but a position, so that no other values get into the drawing', () => {
    const shape = snapTargets(withElements(board(), component('b', 'bend', 700, 700)), settings);
    for (const end of freeEnds(withElements(board(), component('b', 'bend', 700, 700)))) {
      expect(Object.keys(snapPoint({ x: end.point.x + 2, y: end.point.y }, shape, 10).point).sort()).toEqual(['x', 'y']);
    }
  });

  it('can be switched off completely', () => {
    const none = snapTargets(doc, { gridMm: 0, things: false });
    expect(snapPoint({ x: 1101.3, y: 207.1 }, none, 10)).toMatchObject({ kind: 'free', point: { x: 1101.3, y: 207.1 } });
  });

  it('leaves out what is being dragged', () => {
    expect(snapPoint({ x: 1101, y: 207 }, snapTargets(doc, settings, new Set(['a'])), 5).kind).toBe('grid');
  });

  it('keeps to whole angles, and stops level with other things', () => {
    const from = { x: 500, y: 1000 };
    const free = snapDirection(from, { x: 803, y: 1010 }, targets, 8);
    expect(free.point.y).toBeCloseTo(1000, 9);
    expect(free.point.x).toBeCloseTo(800, 9);
    const level = snapDirection(from, { x: 1104, y: 1010 }, targets, 8);
    expect(level).toMatchObject({ kind: 'align', guides: [{ axis: 'x', at: 1100 }] });
    const slanted = snapDirection(from, { x: 700, y: 795 }, targets, 0);
    expect(Math.atan2(slanted.point.y - 1000, slanted.point.x - 500)).toBeCloseTo(-Math.PI / 4, 9);
  });
});

describe('snapping a selection', () => {
  const doc = withElements(board(), line('a', [[100, 200], [500, 200]]), line('b', [[720, 640], [913, 640]]));
  const b = doc.elements[1];
  const moving = { box: elementBounds(doc, b), ends: endsOf(doc, b), anchor: { x: 720, y: 640 } };
  const targets = snapTargets(doc, settings, new Set(['b']));

  it('joins ends that come close', () => {
    const r = snapMove(moving, { x: -216, y: -437 }, targets, 10);
    expect(r).toMatchObject({ kind: 'end', by: { x: -220, y: -440 } });
  });

  it('otherwise keeps to rows and columns, or to the grid', () => {
    expect(snapMove(moving, { x: 304, y: -436 }, targets, 10)).toMatchObject({ kind: 'align', by: { x: 300, y: -440 } });
    expect(snapMove(moving, { x: 304, y: 96 }, targets, 3)).toMatchObject({ kind: 'grid', by: { x: 300, y: 100 } });
  });
});
