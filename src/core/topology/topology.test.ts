import { describe, expect, it } from 'vitest';
import { add, board, component, line, marker, prop, withElements } from '../../../tests/support/build';
import type { TrackDocument } from '../document/types';
import { findContacts } from './contacts';
import { buildGraph } from './graph';
import { type Route, findRoute, setTurn } from './route';

const kinds = (doc: TrackDocument) => {
  const count: Record<string, number> = {};
  for (const n of buildGraph(doc).nodes) count[n.kind] = (count[n.kind] ?? 0) + 1;
  return count;
};
const roles = (r: Route) => [...r.roles].sort().join(' ');

describe('contacts', () => {
  it('joins an end that lands exactly on a line', () => {
    const doc = withElements(board(), line('a', [[0, 100], [400, 100]]), line('b', [[200, 100], [200, 300]]));
    expect(kinds(doc)).toEqual({ junction: 1, end: 3 });
  });

  it('treats an end that pokes through, but stays inside the ink, as the same T', () => {
    for (const past of [2, 5, 9]) {
      const doc = withElements(board(), line('a', [[0, 100], [400, 100]]), line('b', [[200, 100 - past], [200, 300]]));
      expect(kinds(doc)).toEqual({ junction: 1, end: 3 });
    }
  });

  it('treats an end that comes out on the other side as a real stub', () => {
    const doc = withElements(board(), line('a', [[0, 100], [400, 100]]), line('b', [[200, 60], [200, 300]]));
    expect(kinds(doc)).toEqual({ junction: 1, end: 4 });
  });

  it('trims an overshoot at a shallow angle too', () => {
    // 14 mm past the crossing at 30 degrees is 7 mm sideways: still inside a 20 mm line.
    const c = Math.cos(Math.PI / 6);
    const doc = withElements(board(), line('a', [[0, 100], [600, 100]]), line('b', [[300 - 14 * c, 93], [300 + 300 * c, 250]]));
    expect(kinds(doc)).toEqual({ junction: 1, end: 3 });
  });

  it('makes one joint of two lines that overshoot each other at a corner', () => {
    const doc = withElements(board(), line('a', [[0, 100], [206, 100]]), line('b', [[200, 94], [200, 300]]));
    expect(kinds(doc)).toEqual({ joint: 1, end: 2 });
  });

  it('reports an end that stops just short, with the white space left', () => {
    const doc = withElements(board(), line('a', [[0, 100], [400, 100]]), line('b', [[200, 118], [200, 300]]));
    const { nearMisses } = findContacts(doc);
    expect(nearMisses).toHaveLength(1);
    expect(nearMisses[0].gapMm).toBeCloseTo(8, 6);
    expect(kinds(doc)).toEqual({ end: 4 });
  });

  it('reports two ends that nearly meet once per end', () => {
    const doc = withElements(board(), line('a', [[0, 100], [200, 100]]), line('b', [[206, 100], [400, 100]]));
    expect(findContacts(doc).nearMisses.map((m) => m.gapMm)).toEqual([6, 6].map((v) => expect.closeTo(v, 6)));
  });

  it('does not call a distant parallel line a near miss', () => {
    const doc = withElements(board(), line('a', [[0, 100], [400, 100]]), line('b', [[200, 160], [200, 300]]));
    expect(findContacts(doc).nearMisses).toHaveLength(0);
  });

  it('finds lines drawn on top of each other', () => {
    const doc = withElements(board(), line('a', [[0, 100], [1000, 100]]), line('b', [[300, 100], [700, 100]]));
    const { overlaps } = findContacts(doc);
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0].lengthMm).toBeGreaterThan(370);
    expect(overlaps[0].lengthMm).toBeLessThan(430);
  });

  it('joins a line that ends on itself', () => {
    const doc = withElements(board(), line('a', [[100, 100], [700, 100], [700, 600], [300, 600], [300, 100]]));
    expect(kinds(doc)).toEqual({ junction: 1, end: 1 });
  });
});

describe('graph', () => {
  it('sees a crossing as one junction with four arms', () => {
    const doc = withElements(board(), component('c', 'cross', 500, 500));
    const g = buildGraph(doc);
    expect(kinds(doc)).toEqual({ junction: 1, end: 4 });
    expect(g.nodes.find((n) => n.kind === 'junction')!.arms).toHaveLength(4);
  });

  it('sees a figure eight at grade as one junction and two loops', () => {
    const g = buildGraph(withElements(board(), component('c', 'eight', 1000, 1000)));
    expect(g.edges).toHaveLength(2);
    expect(g.nodes).toHaveLength(1);
    expect(g.nodes[0].arms).toHaveLength(4);
  });

  it('takes the crossing out when a bridge carries one line over the other', () => {
    let doc = withElements(board(), component('c', 'eight', 1000, 1000));
    doc = add(doc, (d) => prop(d, 'b', 'bridge', 'c/0', 0));
    const g = buildGraph(doc);
    expect(g.contacts.bridged).toHaveLength(1);
    expect(g.nodes).toHaveLength(1);
    expect(g.nodes[0].kind).toBe('loop');
  });

  it('keeps the crossing when the bridge is somewhere else', () => {
    let doc = withElements(board(), component('c', 'eight', 1000, 1000));
    doc = add(doc, (d) => prop(d, 'b', 'bridge', 'c/0', 900));
    expect(buildGraph(doc).contacts.bridged).toHaveLength(0);
  });

  it('builds the expected network for every junction component', () => {
    const net = (kind: string) => kinds(withElements(board(), component('c', kind, 500, 500)));
    expect(net('tee')).toEqual({ junction: 1, end: 3 });
    expect(net('fork')).toEqual({ junction: 1, end: 3 });
    expect(net('diamond')).toEqual({ junction: 2, end: 2 });
    expect(net('ring')).toEqual({ junction: 2, end: 2 });
    expect(net('bypass')).toEqual({ junction: 2, end: 2 });
    // 3 by 2 cells: 12 points, of which 4 are plain corners.
    expect(net('grid')).toEqual({ junction: 8, joint: 4 });
  });

  it('counts separate parts', () => {
    const doc = withElements(board(), component('a', 'circle', 500, 500), component('b', 'circle', 2000, 1000));
    expect(buildGraph(doc).parts).toBe(2);
  });
});

describe('route', () => {
  it('says what is missing', () => {
    expect(findRoute(board()).status).toBe('no-lines');
    const doc = withElements(board(), line('a', [[100, 100], [900, 100]]));
    expect(findRoute(doc).status).toBe('no-start');
    expect(findRoute(add(doc, (d) => marker(d, 's', 'start', 'a', 0))).status).toBe('no-finish');
  });

  it('runs an open line from start to finish, whichever way it was drawn', () => {
    const doc = withElements(board(), line('a', [[100, 100], [900, 100]]));
    const there = add(doc, (d) => marker(d, 's', 'start', 'a', 0), (d) => marker(d, 'f', 'finish', 'a', 800));
    expect(findRoute(there)).toMatchObject({ status: 'reached', lengthMm: expect.closeTo(800, 6) });
    const back = add(doc, (d) => marker(d, 's', 'start', 'a', 800), (d) => marker(d, 'f', 'finish', 'a', 20));
    expect(findRoute(back)).toMatchObject({ status: 'reached', lengthMm: expect.closeTo(780, 6) });
  });

  it('completes a lap with one start and finish line, in the direction it points', () => {
    const doc = withElements(board(), component('o', 'oval', 1000, 1000));
    const lap = add(doc, (d) => marker(d, 's', 'startFinish', 'o/0', 100));
    const r = findRoute(lap);
    expect(r.status).toBe('reached');
    expect(r.lengthMm).toBeCloseTo(1200 + Math.PI * 600, 3);
    expect(r.legs[0].to).toBeGreaterThan(r.legs[0].from);
    const other = add(doc, (d) => marker(d, 's', 'startFinish', 'o/0', 100, { reversed: true }));
    expect(findRoute(other).legs[0].to).toBeLessThan(findRoute(other).legs[0].from);
  });

  it('calls a closed track without a finish a lap', () => {
    const doc = add(withElements(board(), component('o', 'oval', 1000, 1000)), (d) => marker(d, 's', 'start', 'o/0', 100));
    expect(findRoute(doc)).toMatchObject({ status: 'lap', lengthMm: expect.closeTo(1200 + Math.PI * 600, 3) });
  });

  it('goes straight on at the crossing of a figure eight and covers both loops', () => {
    const doc = add(withElements(board(), component('c', 'eight', 1000, 1000)), (d) => marker(d, 's', 'startFinish', 'c/0', 120));
    const r = findRoute(doc);
    expect(r.status).toBe('reached');
    expect(new Set(r.legs.map((l) => l.edge)).size).toBe(2);
    expect(r.decisions.map((d) => d.why)).toEqual(['straight', 'straight']);
  });

  it('covers the same figure eight with a bridge, now without any junction', () => {
    let doc = add(withElements(board(), component('c', 'eight', 1000, 1000)), (d) => marker(d, 's', 'startFinish', 'c/0', 120));
    const flat = findRoute(doc).lengthMm;
    doc = add(doc, (d) => prop(d, 'b', 'bridge', 'c/0', 0));
    expect(findRoute(doc)).toMatchObject({ status: 'reached', decisions: [], lengthMm: expect.closeTo(flat, 3) });
  });

  it('starts from a box placed on the board next to the end of a line', () => {
    let doc = withElements(board(), line('a', [[100, 100], [900, 100]]));
    doc = add(doc, (d) => marker(d, 's', 'start', 'a', 0, { place: { on: 'board', x: 70, y: 100, rotation: 90 } }), (d) => marker(d, 'f', 'finish', 'a', 800));
    expect(findRoute(doc).status).toBe('reached');
    const far = add(withElements(board(), line('a', [[100, 100], [900, 100]])), (d) => marker(d, 's', 'start', 'a', 0, { place: { on: 'board', x: 100, y: 900, rotation: 0 } }));
    expect(findRoute(far).status).toBe('start-off-line');
  });

  it('finds the finish down a side branch and says which turn is needed', () => {
    let doc = withElements(board(), line('a', [[100, 500], [1500, 500]]), line('b', [[800, 500], [800, 900]]));
    doc = add(doc, (d) => marker(d, 's', 'start', 'a', 0), (d) => marker(d, 'f', 'finish', 'b', 400));
    const r = findRoute(doc);
    expect(r.status).toBe('dead-end');
    expect(r.fix).toHaveLength(1);
    expect(r.fix![0].turn).toBe('right');
    const fixed = findRoute({ ...doc, route: { turns: r.fix! } });
    expect(fixed).toMatchObject({ status: 'reached', lengthMm: expect.closeTo(1100, 6) });
    expect(fixed.decisions[0].why).toBe('chosen');
  });

  it('finds the way out of a grid', () => {
    let doc = withElements(board(), component('g', 'grid', 200, 200, { columns: 4, rows: 3, cell: 250 }));
    doc = add(doc, (d) => marker(d, 's', 'start', 'g/0', 100, { alongMm: 40, acrossMm: 40 }), (d) => marker(d, 'f', 'finish', 'g/2', 600, { alongMm: 40, acrossMm: 40 }));
    const r = findRoute(doc);
    expect(r.status).not.toBe('reached');
    expect(r.fix).toBeDefined();
    expect(findRoute({ ...doc, route: { turns: r.fix! } }).status).toBe('reached');
  });

  it('admits when no way leads to the finish', () => {
    let doc = withElements(board(), line('a', [[100, 100], [900, 100]]), line('b', [[100, 500], [900, 500]]));
    doc = add(doc, (d) => marker(d, 's', 'start', 'a', 0), (d) => marker(d, 'f', 'finish', 'b', 800));
    const r = findRoute(doc);
    expect(r.status).toBe('dead-end');
    expect(r.fix).toBeUndefined();
    expect(roles(r)).toBe('island route');
  });

  it('follows a stored turn and keeps it when the line is edited elsewhere', () => {
    let doc = withElements(board(), component('t', 'tee', 100, 500, { length: 800, branch: 400 }));
    doc = add(doc, (d) => marker(d, 's', 'start', 't/0', 0), (d) => marker(d, 'f', 'finish', 't/0', 800));
    const { decisions } = findRoute(doc);
    expect(decisions).toHaveLength(1);
    const turned = setTurn(doc, decisions[0].arrive, 'right');
    expect(findRoute(turned).status).toBe('dead-end');
    const longer = { ...turned, elements: turned.elements.map((e) => (e.id === 't' && e.type === 'component' ? { ...e, params: { ...e.params, branch: 600 } } : e)) };
    expect(findRoute(longer).decisions[0].why).toBe('chosen');
    expect(findRoute(setTurn(longer, decisions[0].arrive, null)).status).toBe('reached');
  });

  it('tells left from right where two branches leave in the same direction', () => {
    let doc = withElements(board(), component('y', 'fork', 100, 800, { stem: 300, branch: 300, angle: 60, radius: 200 }));
    doc = add(doc, (d) => marker(d, 's', 'start', 'y/0', 0));
    const [decision] = findRoute(doc).decisions;
    expect(decision.options.map((o) => o.name)).toEqual(['left', 'right']);
    expect(decision.why).toBe('guess');
  });

  it('labels every stretch of line', () => {
    let doc = withElements(board(),
      component('d', 'diamond', 200, 500, { lead: 200 }), component('i', 'circle', 2500, 1500, { radius: 100 }),
      line('x', [[300, 500], [300, 800]]));
    doc = add(doc, (d) => marker(d, 's', 'start', 'd/0', 0), (d) => marker(d, 'f', 'finish', 'd/0', 5000));
    const r = findRoute(doc);
    expect(r.status).toBe('reached');
    expect(roles(r)).toBe('dead-end island option route route route route');
  });

  it('stops when the way goes round in circles', () => {
    // The lead joins a ring from the side. Going straight on circles for ever.
    let doc = withElements(board(), component('r', 'circle', 1000, 1000), line('a', [[100, 1000], [700, 1000]]), line('z', [[2000, 100], [2500, 100]]));
    doc = add(doc, (d) => marker(d, 's', 'start', 'a', 0), (d) => marker(d, 'f', 'finish', 'z', 100));
    expect(['endless', 'dead-end']).toContain(findRoute(doc).status);
  });
});
