import { describe, expect, it } from 'vitest';
import { add, board, component, gap, line, marker, node, path, prop, withElements } from '../../../tests/support/build';
import type { PropElement, TrackDocument, TrackElement } from '../document/types';
import { contrast } from '../color';
import { findPath, trackPaths } from '../document/paths';
import { pointAtS } from '../geometry/path';
import { findRoute, setTurn } from '../topology/route';
import { CHECKS } from './checks';
import { routeProblem } from './drawing';
import { applyAll, applyFix } from './fix';
import { newTrackFor } from './new-track';
import { PROFILES, findProfile } from './profiles';
import { allFindings, checkTrack, countsOf, problemsOf } from './report';
import type { Limit, RuleProfile } from './types';

const profile = (check: string, limit: Limit): RuleProfile => ({
  id: 'test', name: 'Test', organiser: '', edition: '', summary: '',
  items: [{ check, status: 'limit', limit, severity: 'error', clause: '1', text: '' }],
});
/** Runs one rule. Gives the outcome and the measured values that broke it. */
const run = (doc: TrackDocument, check: string, limit: Limit) => {
  const [r] = checkTrack(doc, profile(check, limit)).rules;
  return { outcome: r.outcome, measured: r.measured, values: r.findings.map((f) => f.measured), findings: r.findings };
};
const outcome = (doc: TrackDocument, check: string, limit: Limit) => run(doc, check, limit).outcome;
const change = <T extends TrackElement>(doc: TrackDocument, id: string, patch: Partial<T>): TrackDocument => ({
  ...doc, elements: doc.elements.map((e) => (e.id === id ? ({ ...e, ...patch } as TrackElement) : e)),
});

const straight = () => withElements(board(), line('a', [[200, 500], [2200, 500]]));
const withStart = (doc: TrackDocument, id = 'a', s = 0) => add(doc, (d) => marker(d, 's', 'start', id, s));
const withEnds = (doc: TrackDocument, id = 'a') =>
  add(withStart(doc, id), (d) => marker(d, 'f', 'finish', id, findPath(d, id)!.path.length));

describe('rules about lines', () => {
  it('measures the length along the route, or all lines without one', () => {
    expect(run(withEnds(straight()), 'length', { max: 1999 }).values).toEqual([expect.closeTo(2000, 6)]);
    expect(outcome(withEnds(straight()), 'length', { max: 2000 })).toBe('pass');
    expect(run(straight(), 'length', { max: 100 }).findings[0].detail).toContain('not complete');
  });

  it('compares line width with a target, with and without tolerance', () => {
    expect(outcome(straight(), 'line-width', { target: 20 })).toBe('pass');
    expect(outcome(straight(), 'line-width', { target: 19 })).toBe('problem');
    expect(outcome(straight(), 'line-width', { target: 19, tolerance: 1 })).toBe('pass');
  });

  it('counts a sharp corner as radius 0, unless another rule covers corners', () => {
    const doc = withElements(board(), line('a', [[200, 500], [900, 500], [900, 900]]));
    expect(run(doc, 'min-radius', { min: 50 }).values).toEqual([0]);
    const both: RuleProfile = { ...profile('min-radius', { min: 50 }), items: [...profile('min-radius', { min: 50 }).items, ...profile('corner-angle', { min: 90 }).items] };
    expect(checkTrack(doc, both).rules.map((r) => r.outcome)).toEqual(['not-applicable', 'pass']);
  });

  it('accepts a bend that is exactly at the limit', () => {
    const doc = withElements(board(), component('b', 'bend', 500, 500, { radius: 100 }));
    expect(outcome(doc, 'min-radius', { min: 100 })).toBe('pass');
    expect(run(doc, 'min-radius', { min: 100.5 }).values).toEqual([expect.closeTo(100, 6)]);
  });

  it('measures spacing from middle to middle and free space from side to side', () => {
    const doc = withElements(board(), line('a', [[200, 500], [1200, 500]]), line('b', [[200, 640], [1200, 640]]));
    expect(run(doc, 'line-spacing', { min: 150 }).values).toEqual([expect.closeTo(140, 2)]);
    expect(run(doc, 'free-space', { min: 150 }).values).toEqual([expect.closeTo(120, 2)]);
    expect(outcome(doc, 'line-spacing', { min: 140 })).toBe('pass');
    expect(outcome(doc, 'free-space', { min: 120 })).toBe('pass');
  });

  it('measures the edge from the side or from the middle of the line', () => {
    const doc = withElements(board(3000, 2000), line('a', [[200, 100], [1200, 100]]));
    expect(run(doc, 'edge-distance', { min: 100 }).values).toEqual([90]);
    expect(outcome(doc, 'edge-distance-centre', { min: 100 })).toBe('pass');
  });

  it('finds stretches of one bend that are too short', () => {
    const doc = withElements(board(), path('a', [node('n0', 200, 200), node('n1', 600, 200, { radius: 50 }), node('n2', 600, 340, { radius: 50 }), node('n3', 1200, 340)]));
    // Between the two rounded corners only 40 mm of straight line is left.
    expect(run(doc, 'curvature-change', { min: 100 }).values).toContainEqual(expect.closeTo(40, 6));
  });
});

describe('rules about junctions', () => {
  const crossing = (angle: number, length = 800) => withElements(board(), component('c', 'cross', 500, 800, { angle, length }));

  it('measures the crossing angle and the straight line around it', () => {
    expect(outcome(crossing(90), 'crossing-angle', { target: 90, tolerance: 5 })).toBe('pass');
    expect(run(crossing(70), 'crossing-angle', { target: 90, tolerance: 5 }).values).toEqual([expect.closeTo(70, 3)]);
    expect(outcome(crossing(90), 'crossing-straight', { min: 400 })).toBe('pass');
    expect(run(crossing(90), 'crossing-straight', { min: 450 }).values).toEqual([expect.closeTo(400, 3)]);
    expect(outcome(crossing(90), 'crossing-run', { min: 800 })).toBe('pass');
  });

  it('counts a crossing once and ignores one with a bridge', () => {
    const eight = withElements(board(), component('e', 'eight', 1500, 1000));
    expect(run(eight, 'crossings', { allowed: false }).findings).toHaveLength(1);
    const bridged = add(eight, (d) => prop(d, 'b', 'bridge', 'e/0', 0));
    expect(outcome(bridged, 'crossings', { allowed: false })).toBe('pass');
  });

  it('knows a T from a Y', () => {
    expect(outcome(withElements(board(), component('t', 'tee', 500, 500)), 'junction-angle', { target: 90, tolerance: 1 })).toBe('pass');
    const fork = withElements(board(), component('y', 'fork', 500, 500, { angle: 50, radius: 0 }));
    expect(run(fork, 'junction-angle', { target: 90, tolerance: 1 }).values).toEqual([expect.closeTo(50, 3)]);
    expect(outcome(fork, 'split-angle', { min: 30, max: 60 })).toBe('pass');
    expect(outcome(withElements(board(), component('t', 'tee', 500, 500)), 'split-angle', { min: 30, max: 60 })).toBe('not-applicable');
  });
});

describe('rules about gaps', () => {
  const bent = () => withEnds(withElements(board(), path('a', [node('n0', 200, 500), node('n1', 1200, 500, { radius: 100 }), node('n2', 1200, 1500)])));

  it('measures length, spacing and what comes before and after', () => {
    const doc = add(bent(), (d) => gap(d, 'g1', 'a', 300, 100), (d) => gap(d, 'g2', 'a', 460, 100));
    expect(run(doc, 'gap-length', { max: 99 }).values).toHaveLength(2);
    expect(run(doc, 'gap-spacing', { min: 100 }).values).toEqual([expect.closeTo(60, 6)]);
    expect(run(doc, 'gap-before', { min: 100 }).values).toEqual([expect.closeTo(60, 6)]);
    // Only the last gap before the bend counts: it ends at 510 and the bend starts at 900.
    expect(run(doc, 'gap-to-curve', { min: 400 }).values).toEqual([expect.closeTo(390, 6)]);
  });

  it('looks in the direction the robot travels', () => {
    let doc = withElements(board(), path('a', [node('n0', 200, 500), node('n1', 1200, 500, { radius: 100 }), node('n2', 1200, 1500)]));
    doc = add(doc, (d) => marker(d, 's', 'start', 'a', 9999), (d) => marker(d, 'f', 'finish', 'a', 0), (d) => gap(d, 'g', 'a', 700, 100));
    // Driving towards the drawn beginning, 150 mm of straight line leads up to the gap.
    expect(run(doc, 'gap-before', { min: 200 }).values).toEqual([expect.closeTo(150, 6)]);
  });

  it('finds a gap in a bend', () => {
    expect(outcome(add(bent(), (d) => gap(d, 'g', 'a', 960, 60)), 'gap-on-straight', { allowed: false })).toBe('problem');
    expect(outcome(add(bent(), (d) => gap(d, 'g', 'a', 700, 60)), 'gap-on-straight', { allowed: false })).toBe('pass');
  });

  it('has nothing to say without gaps', () => {
    expect(outcome(straight(), 'gap-length', { max: 100 })).toBe('not-applicable');
  });
});

describe('rules about start and finish', () => {
  const lap = () => withElements(board(), component('o', 'oval', 1500, 1000, { length: 2000, width: 800 }));

  it('measures the straight line on both sides', () => {
    // The upper straight is 1200 mm long, so 200 mm from its beginning only 200 are left behind.
    const doc = add(lap(), (d) => marker(d, 's', 'startFinish', 'o/0', 200));
    expect(run(doc, 'start-straight', { min: 250 }).values).toEqual([expect.closeTo(200, 6)]);
  });

  it('measures from finish onward to start', () => {
    const doc = add(lap(), (d) => marker(d, 's', 'start', 'o/0', 1100), (d) => marker(d, 'f', 'finish', 'o/0', 100));
    expect(outcome(doc, 'finish-to-start', { target: 1000 })).toBe('pass');
    expect(outcome(doc, 'finish-to-start', { target: 900 })).toBe('problem');
  });

  it('knows a lap from a run', () => {
    expect(outcome(add(lap(), (d) => marker(d, 's', 'startFinish', 'o/0', 200)), 'closed-track', { allowed: true })).toBe('pass');
    expect(outcome(withEnds(straight()), 'closed-track', { allowed: true })).toBe('problem');
    expect(outcome(withEnds(straight()), 'start-is-finish', { allowed: true })).toBe('problem');
  });

  it('measures markers', () => {
    const doc = add(withEnds(straight()), (d) => marker(d, 't', 'turn', 'a', 400, { alongMm: 25, acrossMm: 30 }));
    expect(run(doc, 'turn-marker-size', { target: 25, tolerance: 2.5 }).values).toEqual([30]);
    expect(run(doc, 'finish-across', { target: 300, tolerance: 30 }).values).toEqual([80]);
  });
});

describe('rules about objects and the field', () => {
  const with1 = (kind: PropElement['kind'], extra: Partial<PropElement> = {}) => add(withEnds(straight()), (d) => prop(d, 'p', kind, 'a', 1000, extra));

  it('measures the field', () => {
    const doc = withElements(board(4500, 2800), line('a', [[500, 500], [900, 500]]));
    expect(outcome(doc, 'field-long', { target: 4500 })).toBe('pass');
    expect(outcome(doc, 'field-short', { target: 2800 })).toBe('pass');
    expect(run(doc, 'field-area', { max: 12 }).values).toEqual([expect.closeTo(12.6, 6)]);
  });

  it('says that an empty board has not been checked', () => {
    expect(checkTrack(board()).status).toBe('not-checked');
  });

  it('compares an obstacle side by side, whichever way it is turned', () => {
    const doc = with1('obstacle', { alongMm: 100, acrossMm: 250, heightMm: 150 });
    expect(outcome(doc, 'obstacle-longest', { max: 250 })).toBe('pass');
    expect(outcome(doc, 'obstacle-middle', { max: 150 })).toBe('pass');
    expect(outcome(doc, 'obstacle-shortest', { max: 99 })).toBe('problem');
  });

  it('measures straight line after an object, from its far side', () => {
    const doc = add(withEnds(withElements(board(), line('a', [[200, 500], [1200, 500], [1200, 900]]))), (d) => prop(d, 'p', 'obstacle', 'a', 800, { alongMm: 100 }));
    expect(run(doc, 'after-obstacle', { min: 200 }).values).toEqual([expect.closeTo(150, 6)]);
  });

  it('works out the tilt of a seesaw and the height of the rest', () => {
    expect(outcome(with1('seesaw', { alongMm: 500, heightMm: 80 }), 'seesaw-angle', { max: 20 })).toBe('pass');
    expect(outcome(with1('seesaw', { alongMm: 300, heightMm: 80 }), 'seesaw-angle', { max: 20 })).toBe('problem');
    expect(outcome(with1('bump', { heightMm: 12 }), 'bump-height', { max: 11 })).toBe('problem');
    expect(outcome(with1('ramp', { alongMm: 600, heightMm: 150 }), 'ramp-arm', { min: 300 })).toBe('pass');
  });

  it('measures the distance of an obstacle to the edge', () => {
    expect(run(with1('obstacle', { alongMm: 100, acrossMm: 200 }), 'obstacle-edge', { min: 500 }).values).toEqual([400]);
  });
});

describe('checks that need no rulebook', () => {
  const checks = (doc: TrackDocument) => checkTrack(doc, findProfile('general')).drawing.map((f) => f.check);

  it('is quiet about a good track', () => {
    expect(checks(withEnds(straight()))).toEqual([]);
  });

  it('asks for a start and a finish, and can add both', () => {
    let doc = straight();
    expect(checks(doc)).toEqual(['start']);
    for (const step of ['no-finish', 'reached']) {
      const [finding] = checkTrack(doc).drawing;
      doc = applyFix(doc, finding.fix!);
      expect(findRoute(doc).status).toBe(step);
    }
    expect(checks(doc)).toEqual([]);
  });

  it('finds an end that stops short and closes it', () => {
    const doc = withEnds(withElements(board(), line('a', [[200, 500], [1200, 500]]), line('b', [[700, 517], [700, 900]])));
    const miss = checkTrack(doc).drawing.find((f) => f.check === 'near-miss')!;
    expect(miss.measured).toBeCloseTo(7, 6);
    expect(checks(doc)).toContain('island');
    const fixed = applyFix(doc, miss.fix!);
    expect(checks(fixed)).toEqual(['branch']);
  });

  it('reports the gap between two ends once, and closes it', () => {
    const doc = withEnds(withElements(board(), line('a', [[200, 500], [700, 500]]), line('b', [[712, 504], [1200, 500]])));
    const misses = checkTrack(doc).drawing.filter((f) => f.check === 'near-miss');
    expect(misses).toHaveLength(1);
    expect(checks(applyAll(doc, misses.map((m) => m.fix!)))).not.toContain('near-miss');
  });

  it('leaves the end of a ready-made part alone and moves the drawn line to it', () => {
    const part = withElements(board(), component('c', 'straight', 500, 500));
    const { path: way } = findPath(part, 'c/0')!;
    const { x } = pointAtS(way, way.length).point;
    const doc = withElements(part, line('b', [[x + 8, 500], [x + 600, 500]]));
    const [miss, ...more] = checkTrack(doc).drawing.filter((f) => f.check === 'near-miss');
    expect(more).toEqual([]);
    expect(miss.fix).toMatchObject({ kind: 'snap-end', pathId: 'b', side: 'start' });
  });

  it('closes a lap whose ends nearly meet', () => {
    const doc = withElements(board(), line('a', [[200, 200], [900, 200], [900, 700], [200, 700], [200, 208]]));
    const misses = checkTrack(doc).drawing.filter((f) => f.check === 'near-miss');
    expect(misses).toHaveLength(1);
    const [fixed] = applyFix(doc, misses[0].fix!).elements;
    expect(fixed.type === 'path' && fixed.shape.closed && fixed.shape.nodes.length).toBe(4);
  });

  it('goes back to straight on when a chosen turn leads nowhere', () => {
    let doc = withElements(board(), line('a', [[200, 500], [1600, 500]]), line('b', [[900, 200], [900, 900]]));
    doc = add(doc, (d) => marker(d, 's', 'start', 'a', 0), (d) => marker(d, 'f', 'finish', 'a', 1400));
    expect(checks(doc)).not.toContain('route');
    doc = setTurn(doc, findRoute(doc).decisions[0].arrive, 'left');
    const finding = checkTrack(doc).drawing.find((f) => f.check === 'route')!;
    expect(finding.title).toBe('The chosen way does not lead to the finish');
    expect(finding.fix).toEqual({ kind: 'use-turns', turns: [] });
    expect(findRoute(applyFix(doc, finding.fix!)).status).toBe('reached');
  });

  it('offers the turns that lead to the finish', () => {
    let doc = withElements(board(), line('a', [[200, 500], [1600, 500]]), line('b', [[900, 500], [900, 900]]));
    doc = add(doc, (d) => marker(d, 's', 'start', 'a', 0), (d) => marker(d, 'f', 'finish', 'b', 400));
    const finding = checkTrack(doc).drawing.find((f) => f.check === 'route')!;
    expect(finding.detail).toContain('One turn leads');
    expect(findRoute(applyFix(doc, finding.fix!)).status).toBe('reached');
  });

  it('finds line outside the board, copies, idle bridges and corners without room', () => {
    expect(checks(withEnds(withElements(board(1000, 1000), line('a', [[200, 500], [1200, 500]]))))).toContain('board');
    expect(checks(withEnds(withElements(board(), line('a', [[200, 500], [1200, 500]]), line('b', [[200, 500], [1200, 500]]))))).toContain('overlap');
    expect(checks(add(withEnds(straight()), (d) => prop(d, 'b', 'bridge', 'a', 900)))).toContain('bridge');
    const tight = withEnds(withElements(board(), path('a', [node('n0', 200, 500), node('n1', 300, 500, { radius: 300 }), node('n2', 300, 900)])));
    const corner = checkTrack(tight).drawing.find((f) => f.check === 'corner')!;
    expect(corner.measured).toBeCloseTo(100, 6);
    expect(checks(applyFix(tight, corner.fix!))).not.toContain('corner');
  });

  it('warns about weak contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 6);
    const doc = withEnds(straight());
    expect(checks({ ...doc, line: { ...doc.line, color: '#bbbbbb' } })).toContain('contrast');
    expect(checks({ ...doc, line: { ...doc.line, color: '#ffffff' }, board: { ...doc.board, color: '#000000' } })).toEqual([]);
  });

  it('says when a sensor bar covers two lines', () => {
    const doc = withEnds(withElements(board(), line('a', [[200, 500], [1200, 500]]), line('b', [[200, 540], [1200, 540]])));
    expect(checks(doc)).toContain('sensors');
  });
});

describe('a new track for a rulebook', () => {
  it.each(PROFILES.filter((p) => p.board).map((p) => [p.id, p] as const))('%s begins with a board and a line that its own rules accept', (_, p) => {
    const empty = newTrackFor(p);
    expect(empty.rules.profileId).toBe(p.id);
    const { widthMm, heightMm } = empty.board;
    const report = checkTrack(withElements(empty, line('a', [[widthMm * 0.3, heightMm / 2], [widthMm * 0.7, heightMm / 2]])));
    const sizes = report.rules.filter((r) => /^(line-width|field-)/.test(r.item.check));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((r) => r.outcome !== 'pass')).toEqual([]);
    expect(contrast(empty.board.color, empty.line.color)).toBeGreaterThan(10);
  });
});

describe('profiles', () => {
  it('only use checks that exist, and name their source', () => {
    expect(new Set(PROFILES.map((p) => p.id)).size).toBe(PROFILES.length);
    for (const p of PROFILES) {
      for (const item of p.items) {
        if (item.status === 'limit') {
          expect(Object.keys(CHECKS), `${p.id}: ${item.check}`).toContain(item.check);
          const uses = CHECKS[item.check].uses;
          for (const field of Object.keys(item.limit ?? {})) expect(uses, `${p.id}: ${item.check}`).toContain(field);
          if (uses.length > 0) expect(item.limit, `${p.id}: ${item.check}`).toBeDefined();
        }
        expect(item.text.length).toBeGreaterThan(5);
      }
      if (p.id !== 'general') {
        expect(p.sourceUrl).toMatch(/^https:/);
        expect(p.readOn).toMatch(/^\d{4}-\d\d-\d\d$/);
      }
    }
  });

  it('use every check at least once between them, or it is in a test above', () => {
    const used = new Set(PROFILES.flatMap((p) => p.items.map((i) => i.check)));
    // These are for people who write their own rules.
    const extra = ['zigzags'];
    expect(Object.keys(CHECKS).filter((c) => !used.has(c))).toEqual(extra);
  });

  it('give the same drawing different results', () => {
    // A 60 mm bend: too tight for Robotrace, fine for Robotex.
    const doc = withEnds(withElements(board(4000, 2500), component('c', 'uturn', 1500, 800, { radius: 60, lead: 400 })), 'c/0');
    const radius = (id: string) => checkTrack(doc, findProfile(id)).rules.find((r) => r.item.check === 'min-radius')!.outcome;
    expect(radius('robotrace-ntf')).toBe('problem');
    expect(radius('robotex-line-2026')).toBe('pass');
    expect(radius('rcj-rescue-line-2026')).toBe('unspecified');
  });

  it('never claim approval', () => {
    const doc = withEnds(straight());
    const text = JSON.stringify(PROFILES.map((p) => checkTrack(doc, p))).toLowerCase();
    for (const word of ['approved', 'compliant', 'certified']) expect(text).not.toContain(word);
  });

  it('report a robotrace course that follows all the measurable rules', () => {
    let doc = withElements({ ...board(4000, 3000), line: { widthMm: 19, color: '#ffffff' }, board: { widthMm: 4000, heightMm: 3000, color: '#000000' } },
      component('o', 'rounded', 2000, 1500, { length: 3000, width: 2000, corner: 300 }));
    doc = add(doc, (d) => marker(d, 's', 'start', 'o/0', 1900), (d) => marker(d, 'f', 'finish', 'o/0', 900));
    const report = checkTrack(applyFix(doc, { kind: 'corner-markers' }), findProfile('robotrace-ntf'));
    expect(allFindings(report)).toEqual([]);
    expect(report.status).toBe('needs-review');
  });
});

it('checks every component against every profile without failing', () => {
  for (const kind of ['oval', 'eight', 'grid', 'ring', 'spiral', 'zigzag', 'pigtail', 'humps']) {
    const doc = withStart(withElements(board(5000, 4000), component('c', kind, 2000, 2000)), 'c/0');
    for (const p of PROFILES) expect(checkTrack(doc, p).rules).toHaveLength(p.items.length);
  }
});

it('leaves elements alone when nothing can be repaired', () => {
  const doc = change(withEnds(straight()), 'a', { locked: true });
  expect(checkTrack(doc).drawing).toEqual([]);
});

describe('one entry for each kind of problem', () => {
  const lines = (widths: (number | undefined)[]) => withElements(board(3000, 6000), ...widths.map((widthMm, i) =>
    line(`l${i}`, [[200, 200 + i * 80], [2200, 200 + i * 80]], false, widthMm === undefined ? {} : { widthMm })));

  it('counts the places instead of repeating the problem', () => {
    const report = checkTrack(lines([undefined, undefined, undefined]), profile('line-width', { target: 19 }));
    const [width] = problemsOf(report).filter((p) => p.title.includes('width'));
    expect(width).toMatchObject({ detail: 'It measures 20 mm. The rule asks for 19 mm.', clause: '1', more: 0 });
    expect(width.places.map((f) => f.elementIds[0]).sort()).toEqual(['l0', 'l1', 'l2']);
  });

  it('gives the range when the places differ', () => {
    const [width] = problemsOf(checkTrack(lines([30, 45, 20]), profile('line-width', { max: 25 }))).filter((p) => p.title.includes('width'));
    expect(width.detail).toBe('Measured: 30 mm to 45 mm. The rule asks for at most 25 mm.');
    expect(width.places).toHaveLength(2);
  });

  it('is counted by how serious it is, and a mere note is not counted', () => {
    const report = checkTrack(lines([30, 45, 20]), { ...profile('line-width', { max: 25 }), items: [
      ...profile('line-width', { max: 25 }).items,
      { ...profile('length', { max: 100 }).items[0], severity: 'warning' }, { ...profile('gaps', { allowed: true }).items[0], severity: 'info' },
    ] });
    const all = problemsOf(report);
    const having = (severity: string) => all.filter((p) => p.severity === severity).length;
    expect([having('error'), having('warning')]).toEqual([1, 2]);
    expect(countsOf(all)).toEqual(['1 problem', '2 warnings']);
    expect(countsOf(all.filter((p) => p.severity !== 'error'))).toEqual(['2 warnings']);
    expect(countsOf(all.filter((p) => p.severity === 'info'))).toEqual([]);
  });

  it('says how many places are left out of a very long list', () => {
    const [width] = problemsOf(checkTrack(lines(Array.from({ length: 70 }, () => undefined)), profile('line-width', { target: 19 }))).filter((p) => p.title.includes('width'));
    expect(width.places.length + width.more).toBe(70);
    expect(width.more).toBeGreaterThan(0);
  });

  it('puts the width right everywhere in one step, but not on locked lines', () => {
    const rule = profile('line-width', { target: 19 });
    const doc = change(lines([undefined, 30, 45]), 'l2', { locked: true });
    const fixes = problemsOf(checkTrack(doc, rule)).flatMap((p) => p.places).flatMap((f) => (f.fix?.kind === 'line-width' ? [f.fix] : []));
    expect(fixes).toHaveLength(1);
    const after = applyAll(doc, fixes);
    expect(trackPaths(after).map((p) => p.widthMm)).toEqual([19, 19, 45]);
    // A width that is allowed already stays, and only the odd line changes.
    const range = profile('line-width', { min: 15, max: 25 });
    const [fix] = checkTrack(lines([undefined, 30]), range).rules[0].findings.flatMap((f) => (f.fix ? [f.fix] : []));
    expect(trackPaths(applyAll(lines([undefined, 30]), [fix])).map((p) => p.widthMm)).toEqual([20, 20]);
  });
});

describe('why there is nothing to drive', () => {
  const why = (doc: TrackDocument) => routeProblem(checkTrack(doc).drawing);
  const beside = (doc: TrackDocument, kind: 'start' | 'finish') => add(doc, (d) => marker(d, kind, kind, 'a', 0, { place: { on: 'board', x: 1200, y: 1500, rotation: 0 } }));

  it.each([
    ['no start', straight(), 'no-start', 'There is no start yet', true],
    ['a lap without a start', withElements(board(), component('o', 'oval', 1200, 800)), 'no-start', 'There is no start yet', true],
    ['a start beside the line', beside(straight(), 'start'), 'start-off-line', 'The start is not on a line', false],
    ['no finish', withStart(straight()), 'no-finish', 'There is no finish yet', true],
    ['a finish beside the line', beside(withStart(straight()), 'finish'), 'finish-off-line', 'The finish is not on a line', false],
    ['a finish on another line', add(withStart(withElements(straight(), line('b', [[200, 900], [2200, 900]]))), (d) => marker(d, 'f', 'finish', 'b', 1000)), 'dead-end', 'The finish cannot be reached', false],
  ] as const)('is said for %s', (_, doc, status, title, repair) => {
    expect(findRoute(doc).status).toBe(status);
    expect(why(doc)?.title).toBe(title);
    expect(why(doc)?.fix !== undefined).toBe(repair);
  });

  it('is nothing when the route is complete, or when there are no lines at all', () => {
    expect(why(withEnds(straight()))).toBeUndefined();
    const lap = add(withElements(board(), component('o', 'oval', 1200, 800)), (d) => marker(d, 's', 'start', trackPaths(d)[0].id, 0));
    expect(findRoute(lap).status).toBe('lap');
    expect(why(lap)).toBeUndefined();
    expect(why(board())).toBeUndefined();
  });
});

describe('what a check says it measured', () => {
  const round = component('u', 'uturn', 500, 500);
  const bend = withEnds(withElements(board(), round), trackPaths(withElements(board(), round))[0].id);
  const crossed = withElements(board(), line('a', [[200, 500], [2200, 500]]), line('b', [[1000, 100], [1000, 900]]));

  it('is never the good news when something was found', () => {
    const gaps = add(straight(), (d) => gap(d, 'g', 'a', 1000, 40));
    expect(run(gaps, 'gaps', { allowed: false })).toMatchObject({ outcome: 'problem', measured: '1 on the track' });
    expect(run(straight(), 'gaps', { allowed: false })).toMatchObject({ outcome: 'pass', measured: 'None' });
    expect(run(crossed, 'crossings', { allowed: false })).toMatchObject({ outcome: 'problem', measured: '1 on the track' });
    expect(run(straight(), 'crossings', { allowed: false })).toMatchObject({ outcome: 'pass', measured: 'None' });
  });

  it('counts the corner markers that are there', () => {
    const before = run(bend, 'corner-markers', {});
    const n = before.findings.length;
    expect(before.measured).toBe(`0 of ${n} places have one`);
    const fixed = applyFix(bend, { kind: 'corner-markers' });
    expect(run(fixed, 'corner-markers', {}).measured).toBe(`All ${n} places have one`);
    const first = fixed.elements.find((e) => e.type === 'marker' && e.kind === 'corner')!;
    const less = { ...fixed, elements: fixed.elements.filter((e) => e !== first) };
    expect(run(less, 'corner-markers', {}).measured).toBe(`${n - 1} of ${n} places have one`);
  });

  it('says how far something lies beyond the edge, because a distance is never below zero', () => {
    const out = withElements(board(), line('a', [[200, -60], [2200, -60]]));
    const edge = run(out, 'edge-distance', { min: 100 });
    expect(edge).toMatchObject({ outcome: 'problem', values: [expect.closeTo(-70, 9)], measured: '70 mm beyond the edge' });
    expect(edge.findings[0]).toMatchObject({
      value: '70 mm beyond the edge',
      detail: 'It measures 70 mm beyond the edge. The rule asks for at least 100 mm. Measured from the side of the line.',
    });
    expect(run(out, 'edge-distance-centre', { min: 100 }).measured).toBe('60 mm beyond the edge');
    const box = add(straight(), (d) => prop(d, 'o', 'obstacle', 'a', 1000, { alongMm: 100, acrossMm: 100, place: { on: 'board', x: 20, y: 500, rotation: 0 } }));
    expect(run(box, 'obstacle-edge', { min: 100 }).measured).toBe('30 mm beyond the edge');
  });

  it('says how much two lines overlap', () => {
    const close = withElements(board(), line('a', [[200, 500], [2200, 500]]), line('b', [[200, 512], [2200, 512]]));
    const space = run(close, 'free-space', { min: 100 });
    expect(space.findings[0]).toMatchObject({ value: '8 mm of overlap', measured: expect.closeTo(-8, 1) });
  });

  it('gives a range in words too', () => {
    const doc = withElements(board(), line('a', [[200, -60], [2200, -60]]), line('b', [[200, 60], [2200, 60]]));
    const [edge] = problemsOf(checkTrack(doc, profile('edge-distance', { min: 100 }))).filter((p) => p.title.includes('edge'));
    expect(edge.detail).toBe('Measured: 70 mm beyond the edge to 50 mm. The rule asks for at least 100 mm.');
  });

  it('counts the gaps that are in a bend', () => {
    const id = trackPaths(bend)[0].id;
    const middle = findPath(bend, id)!.path.length / 2;
    const curved = add(bend, (d) => gap(d, 'g', id, middle, 40));
    expect(run(curved, 'gap-on-straight', {})).toMatchObject({ outcome: 'problem', measured: '0 of 1 on straight line' });
  });
});

describe('markers where the bend changes', () => {
  const bend = withElements(board(), component('u', 'uturn', 500, 500));
  const id = trackPaths(bend)[0].id;
  const doc = () => withEnds(bend, id);

  it('finds every change without a marker, and places them all in one step', () => {
    const before = run(doc(), 'corner-markers', {});
    expect(before.outcome).toBe('problem');
    const fixed = applyFix(doc(), before.findings[0].fix!);
    expect(fixed.elements.filter((e) => e.type === 'marker' && e.kind === 'corner')).toHaveLength(before.findings.length);
    expect(outcome(fixed, 'corner-markers', {})).toBe('pass');
    expect(findPath(fixed, id)).toBeTruthy();
  });

  it('puts them on the left of a robot that drives against the drawn direction', () => {
    const back = add(bend, (d) => marker(d, 's', 'start', id, findPath(d, id)!.path.length), (d) => marker(d, 'f', 'finish', id, 0));
    const fixed = applyFix(back, { kind: 'corner-markers' });
    expect(fixed.elements.filter((e) => e.type === 'marker' && e.kind === 'corner').every((e) => 'reversed' in e && e.reversed)).toBe(true);
    expect(outcome(fixed, 'corner-markers', {})).toBe('pass');
  });

  it('reports a marker on the wrong side or on a plain straight', () => {
    const fixed = applyFix(doc(), { kind: 'corner-markers' });
    const [first] = fixed.elements.filter((e) => e.type === 'marker' && e.kind === 'corner');
    const flipped = change(fixed, first.id, { offsetMm: 65 });
    expect(run(flipped, 'corner-markers', {}).findings.map((f) => f.title)).toEqual([
      'There is no marker where the bend changes', 'This corner marker is in the wrong place',
    ]);
  });
});
