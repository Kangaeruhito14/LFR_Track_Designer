import { describe, expect, it } from 'vitest';
import { add, board, component, gap, line, marker, node, path, prop, withElements } from '../../../tests/support/build';
import { CATALOG } from '../components/catalog';
import { estimateSpeed } from '../analysis/course';
import { findPath } from '../document/paths';
import type { SpanElement, TrackDocument, ZoneElement } from '../document/types';
import { drive, frameAt, sensorOffsets } from './drive';
import { ROBOT_PRESETS } from './profile';

/** Start and finish on the first line of element `c`. */
function ready(doc: TrackDocument, id = 'c/0'): TrackDocument {
  const p = findPath(doc, id)!;
  return p.path.closed
    ? add(doc, (d) => marker(d, 's', 'startFinish', id, 0, { alongMm: 20, acrossMm: 200 }))
    : add(doc, (d) => marker(d, 's', 'start', id, 0), (d) => marker(d, 'f', 'finish', id, p.path.length));
}
const on = (kind: string, params = {}) => ready(withElements(board(5000, 4000), component('c', kind, 2000, 2000, params)));
const straight = () => ready(withElements(board(3000, 1000), line('a', [[200, 500], [2700, 500]])), 'a');

describe('the test drive', () => {
  it('gets every robot round every circuit and through every section', () => {
    for (const def of CATALOG.filter((d) => d.group !== 'junctions')) {
      for (const robot of ROBOT_PRESETS) expect(drive(on(def.kind), { robot }).status, `${robot.name} on ${def.kind}`).toBe('finished');
    }
  });

  it('takes longer than the ideal estimate, but not absurdly longer', () => {
    const doc = on('oval');
    const ideal = estimateSpeed(doc)!.seconds;
    const real = drive(doc, { pace: 1 }).seconds;
    expect(real).toBeGreaterThan(ideal * 0.95);
    expect(real).toBeLessThan(ideal * 1.6);
  });

  it('rolls over a gap on a straight line', () => {
    expect(drive(add(straight(), (d) => gap(d, 'g', 'a', 1200, 150))).status).toBe('finished');
  });

  it('gets lost in a gap that never ends', () => {
    const result = drive(add(straight(), (d) => gap(d, 'g', 'a', 1500, 1400)));
    expect(result.status).toBe('lost');
    expect(result.lostAt!.x).toBeGreaterThan(1000);
  });

  it('follows a light line across a dark block and out again', () => {
    const invert = (d: TrackDocument): SpanElement => ({ ...gap(d, 'i', 'a', 1200, 400), kind: 'invert', bandMm: 200 });
    const doc = add(straight(), invert);
    const result = drive(doc);
    expect(result.status).toBe('finished');
    expect(Math.max(...result.strain)).toBeLessThan(15);
  });

  it('follows a bend inside a dark area', () => {
    const zone: ZoneElement = {
      id: 'z', type: 'zone', layerId: 'track', fill: 'line', flipsLine: true,
      outline: { closed: true, nodes: [node('a', 500, 200), node('b', 1700, 200), node('c', 1700, 1500), node('d', 500, 1500)] },
    };
    const doc = ready(withElements(board(3000, 2000), zone, path('a', [node('p', 200, 600), node('q', 1200, 600, { radius: 200 }), node('r', 1200, 1900)])), 'a');
    expect(drive(doc).status).toBe('finished');
  });

  it('works with a white line on black', () => {
    const doc = on('eight');
    expect(drive({ ...doc, line: { ...doc.line, color: '#ffffff' }, board: { ...doc.board, color: '#000000' } }).status).toBe('finished');
  });

  it('stays on a bridge and passes under it', () => {
    const plain = on('eight');
    const bridged = add(plain, (d) => prop(d, 'b', 'bridge', 'c/0', findPath(d, 'c/0')!.path.length / 4, { alongMm: 500 }));
    expect(drive(bridged).status).toBe('finished');
  });

  it('ignores objects, as it says', () => {
    expect(drive(add(straight(), (d) => prop(d, 'o', 'obstacle', 'a', 900))).status).toBe('finished');
  });

  it('swings its bar out of a bend as far as geometry says', () => {
    // With the axle on a circle of radius R, a bar L ahead is √(R² + L²) − R away from it.
    const doc = on('spiral', { halves: 3, spacing: 200 });
    const strain = (sensorAheadMm: number) => Math.max(...drive(doc, { robot: { ...ROBOT_PRESETS[1], sensorAheadMm }, pace: 0.4 }).strain);
    expect(strain(130)).toBeGreaterThan(2 * strain(50));
  });

  it('is faster at a higher pace', () => {
    const doc = on('wave');
    expect(drive(doc, { pace: 1 }).seconds).toBeLessThan(drive(doc, { pace: 0.5 }).seconds);
  });

  it('has nothing to drive without a route', () => {
    expect(drive(withElements(board(), line('a', [[0, 0], [100, 0]]))).status).toBe('no-route');
    expect(drive(board()).status).toBe('no-route');
  });

  it('gives the same result every time', () => {
    expect(drive(on('zigzag'))).toEqual(drive(on('zigzag')));
  });
});

describe('playing it back', () => {
  it('blends between frames and stops at the last one', () => {
    const result = drive(straight());
    const early = frameAt(result, 0.4)!;
    const later = frameAt(result, 0.41)!;
    expect(later.x).toBeGreaterThan(early.x);
    expect(frameAt(result, 999)!.x).toBe(result.frames[result.frames.length - 1].x);
    expect(frameAt(drive(board()), 1)).toBeNull();
  });

  it('places the sensors evenly around the middle', () => {
    expect(sensorOffsets({ ...ROBOT_PRESETS[0], sensorCount: 4, sensorPitchMm: 10 })).toEqual([-15, -5, 5, 15]);
  });
});
