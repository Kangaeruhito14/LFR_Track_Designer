/** Runs every example track through the whole program and compares with the answers worked out by hand. */
import { describe, expect, it } from 'vitest';
import { closeApproaches } from '@/core/analysis/clearance';
import { estimateSpeed } from '@/core/analysis/course';
import { factsOf } from '@/core/analysis/facts';
import { boundsOf } from '@/core/document/bounds';
import { groupElements, transformElements } from '@/core/document/edit';
import { findPath, trackPaths } from '@/core/document/paths';
import { parseDocumentText, writeDocument } from '@/core/document/parse';
import type { TrackDocument } from '@/core/document/types';
import { exportDxf } from '@/core/export/dxf';
import { outlinesOf } from '@/core/export/outline';
import { exportSvg } from '@/core/export/svg';
import * as B from '@/core/geometry/bounds';
import { pointAtS } from '@/core/geometry/path';
import { turnAbout } from '@/core/geometry/transform';
import { openText, trackFromDrawing } from '@/core/import';
import { DEFAULT_PRINT } from '@/core/print/options';
import { planPrint } from '@/core/print/plan';
import { brightnessOf } from '@/core/raster';
import { ROBOT_PRESETS } from '@/core/robot/profile';
import { PROFILES, findProfile } from '@/core/rules/profiles';
import { checkTrack, problemsOf } from '@/core/rules/report';
import type { RuleItem } from '@/core/rules/types';
import { buildScene } from '@/core/scene/build';
import { findContacts } from '@/core/topology/contacts';
import { buildGraph } from '@/core/topology/graph';
import { findRoute } from '@/core/topology/route';
import { EXAMPLES, type Truth, example } from './corpus/tracks';
import { board, component, line, withElements } from './support/build';

const near = (v: number, digits = 6) => expect.closeTo(v, digits);

/** Problems by the name of the check, with the number of places. Hints do not count. */
function problems(doc: TrackDocument): Record<string, number> {
  const count: Record<string, number> = {};
  for (const p of problemsOf(checkTrack(doc))) if (p.severity !== 'info') count[p.places[0].check] = (count[p.places[0].check] ?? 0) + p.places.length + p.more;
  return count;
}

function answers(doc: TrackDocument): Truth {
  const facts = factsOf(doc);
  const route = findRoute(doc);
  const graph = buildGraph(doc);
  const box = trackPaths(doc).reduce((all, p) => B.union(all, p.path.bounds), B.EMPTY);
  const plan = planPrint(doc, buildScene(doc, { print: true, placementMarks: true }), { ...DEFAULT_PRINT, layout: 'tiles', paperId: 'a4' });
  return {
    ink: facts.inkMm, route: route.status, ...(facts.lap ? { lap: true as const } : {}), ...(facts.routeMm === null ? {} : { routeMm: facts.routeMm }), tightest: facts.tightestMm, corners: facts.corners,
    box: [box.minX, box.minY, box.maxX, box.maxY], junctions: facts.junctions, looseEnds: graph.nodes.filter((n) => n.kind === 'end').length, parts: graph.parts,
    bridged: graph.contacts.bridged.length, problems: problems(doc), a4: [plan.rows, plan.cols],
  };
}

describe('example tracks', () => {
  for (const { id, about, build, truth } of EXAMPLES) {
    it(`${id}: ${about}`, () => {
      expect(answers(build())).toEqual({
        bridged: 0, ...truth, ink: near(truth.ink), ...(truth.routeMm === undefined ? {} : { routeMm: near(truth.routeMm) }),
        tightest: truth.tightest === null ? null : near(truth.tightest), box: truth.box.map((v) => near(v)),
      });
    });
  }
});

/** Is there ink at this place of the printed board? */
const printed = (doc: TrackDocument) => {
  const map = brightnessOf(buildScene(doc, { print: true }), 2);
  return (x: number, y: number) => map.at(x, y) < 0.5;
};
/** The result of one rule, as if a rulebook asked for just this. */
const rule = (doc: TrackDocument, check: string, limit: RuleItem['limit']) =>
  checkTrack(doc, { ...findProfile('general'), items: [{ check, status: 'limit', limit, severity: 'error', text: 'Only this.' }] }).rules[0];

describe('what a robot meets on the way', () => {
  it('goes straight on where a branch leaves or another line crosses, and has to choose at a fork', () => {
    const choices = (id: string) => findRoute(example(id)).decisions.map((d) => [d.why, d.options.map((o) => Math.round(o.turnDeg)).sort((a, b) => a - b)]);
    expect(choices('tee')).toEqual([['straight', [0, 90]]]);
    expect(choices('cross')).toEqual([['straight', [-90, 0, 90]]]);
    // atan(200 / 400) to either side: neither is straighter than the other.
    expect(choices('fork')).toEqual([['guess', [-27, 27]]]);
    // Twice through each of the two crossings.
    expect(choices('crosses itself twice').map(([why]) => why)).toEqual(['straight', 'straight', 'straight', 'straight']);
    expect(choices('eight with bridge')).toEqual([]);
  });

  it('is told that no choice of turns leads to a finish on another line', () => {
    const route = findRoute(example('no way to the finish'));
    expect(route.fix).toBeUndefined();
    expect(route.roles.filter((r) => r === 'island')).toHaveLength(1);
  });
});

describe('exact shapes', () => {
  it('a long S has no kink: its direction never changes faster than its radius allows', () => {
    const { path } = trackPaths(example('s-bend'))[0];
    for (let s = 1; s < path.length; s++) {
      const [a, b] = [pointAtS(path, s - 1).tangent, pointAtS(path, s).tangent];
      expect(Math.abs(Math.asin(a.x * b.y - a.y * b.x))).toBeLessThanOrEqual(1 / 400 + 1e-9);
    }
  });

  it('every ring of the spiral is 110 mm outside the one before', () => {
    const { path } = trackPaths(example('spiral'))[0];
    const radii = path.pieces.map(({ seg }) => (seg.kind === 'arc' ? seg.r : NaN));
    expect(radii.map((r) => Math.round(r * 1e6) / 1e6)).toEqual([495, 385, 275, 165, 55, 55, 165, 275, 385, 495]);
    for (const near of closeApproaches(example('spiral'), 200)) expect(near.centreMm).toBeCloseTo(110, 1);
  });

  it('the rows of the serpentine are 90 mm apart, each pair once', () => {
    const rows = closeApproaches(example('serpentine'), 100);
    expect(rows).toHaveLength(5);
    for (const { centreMm, spaceMm } of rows) expect([centreMm, spaceMm]).toEqual([near(90, 1), near(70, 1)]);
  });

  it('a gap of 120 mm is white for exactly 120 mm, in print too', () => {
    const doc = example('gap');
    const ink = printed(doc);
    expect([638, 642, 758, 762].map((x) => ink(x, 500))).toEqual([true, false, false, true]);
    expect(rule(doc, 'gap-length', { max: 120 }).outcome).toBe('pass');
    expect(rule(doc, 'gap-length', { max: 119 }).findings[0].measured).toBeCloseTo(120, 9);
  });

  it('a wide stretch is 40 mm wide where it should be, and 20 mm elsewhere', () => {
    const doc = example('width');
    const ink = printed(doc);
    // From 550 to 850 mm on the board, 20 mm to either side.
    expect([548, 552, 848, 852].map((x) => ink(x, 518))).toEqual([false, true, true, false]);
    expect([ink(700, 522), ink(600, 508), ink(400, 508), ink(400, 512)]).toEqual([false, true, true, false]);
    expect(rule(doc, 'width-range', { max: 30 }).findings[0].measured).toBe(40);
    expect(rule(doc, 'width-stretch', { min: 301 }).findings[0].measured).toBeCloseTo(300, 9);
    // It also counts for the white space beside the line: 100 mm between the middles, minus 20 and 10 mm.
    const two = withElements(doc, line('b', [[200, 600], [1200, 600]]));
    expect(rule(two, 'free-space', { min: 80 }).findings.map((f) => f.measured)).toEqual([near(70, 1)]);
    expect(rule(two, 'free-space', { min: 69 }).outcome).toBe('pass');
  });

  it('an obstacle keeps its distance to the edge of the board', () => {
    const doc = example('obstacle');
    expect(rule(doc, 'obstacle-edge', { min: 450 }).outcome).toBe('pass');
    expect(rule(doc, 'obstacle-edge', { min: 451 }).findings[0].measured).toBeCloseTo(450, 9);
  });

  it('what sticks out of the board is measured from the side of the line', () => {
    const [outside] = checkTrack(example('over the edge')).drawing.filter((f) => f.check === 'board');
    expect(outside.measured).toBeCloseTo(-5, 9);
  });
});

describe('two strokes', () => {
  it('that nearly touch have the white between them measured, and are joined exactly', () => {
    const [miss] = findContacts(example('nearly touching')).nearMisses;
    expect(miss.gapMm).toBeCloseTo(5, 9);
    expect(miss.targetPoint).toEqual({ x: near(700), y: near(500) });
  });

  it('that lie on each other are reported with the length they share', () => {
    const shared = (...lines: [number, number][][]) =>
      findContacts(withElements(board(), ...lines.map((points, i) => line(`l${i}`, points)))).overlaps.reduce((sum, o) => sum + o.lengthMm, 0);
    expect(shared([[200, 500], [800, 500]], [[600, 500], [1200, 500]])).toBeCloseTo(200, 0);
    // A copy left behind, 1000 + 500 mm.
    expect(shared([[200, 300], [1200, 300], [1200, 800]], [[200, 300], [1200, 300], [1200, 800]])).toBeCloseTo(1500, 0);
    expect(shared([[200, 500], [1200, 500]], [[700, 200], [700, 800]])).toBe(0);
  });
});

describe('moving, reading and writing', () => {
  it('a group turned twelve times by 30° is back where it was, and never changes its length', () => {
    const before = withElements(board(3000, 3000), component('a', 'zigzag', 1000, 1400, { corner: 20 }), component('b', 'spiral', 1700, 2000, { halves: 3 }));
    const ids = new Set(['a', 'b']);
    let doc = groupElements(before, ids);
    expect(new Set(doc.elements.map((e) => e.groupId)).size).toBe(1);
    for (let i = 0; i < 12; i++) {
      doc = transformElements(doc, ids, turnAbout({ x: 1500, y: 1500 }, 30));
      expect(factsOf(doc).inkMm).toBeCloseTo(factsOf(before).inkMm, 6);
      expect(factsOf(doc).tightestMm).toBeCloseTo(factsOf(before).tightestMm!, 6);
    }
    const [a, b] = [boundsOf(before, ids), boundsOf(doc, ids)];
    for (const side of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(b[side]).toBeCloseTo(a[side], 3);
  });

  it('a drawing in mm, px, pt or its own units is 1200 mm wide, inside nested groups too', () => {
    const draw = (size: string, box: string, unit: number) => {
      const body = `<g transform="translate(${100 * unit} 0)"><g transform="rotate(90)"><g transform="scale(2)"><path d="M${50 * unit} 0H${350 * unit}" fill="none" stroke="#000" stroke-width="${10 * unit}"/></g></g></g>`;
      const opened = openText(`<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="${box}">${body}</svg>`, 'drawing.svg');
      if (opened.kind !== 'drawing') throw new Error('not a drawing');
      return trackFromDrawing(opened.drawing, opened.name).doc;
    };
    const [px, pt] = [96 / 25.4, 72 / 25.4];
    for (const doc of [
      draw('width="1200mm" height="800mm"', '0 0 1200 800', 1),
      draw('width="120cm" height="80cm"', '0 0 600 400', 0.5),
      draw(`width="${1200 * px}" height="${800 * px}"`, `0 0 ${1200 * px} ${800 * px}`, px),
      draw(`width="${1200 * pt}pt" height="${800 * pt}pt"`, `0 0 ${1200 * pt} ${800 * pt}`, pt),
    ]) {
      expect([doc.board.widthMm, doc.board.heightMm, doc.line.widthMm]).toEqual([near(1200, 1), near(800, 1), near(20, 2)]);
      const [{ path: { bounds, length } }] = trackPaths(doc);
      expect(length).toBeCloseTo(600, 1);
      expect([bounds.minX, bounds.minY, bounds.maxX, bounds.maxY]).toEqual([100, 100, 100, 700].map((v) => near(v, 1)));
    }
  });

  it('notes and hidden layers are neither printed, exported nor measured', () => {
    const doc = example('straight');
    const secret: TrackDocument = {
      ...doc,
      layers: [...doc.layers, { id: 'old', name: 'Old version', visible: false, locked: false, prints: true }],
      elements: [
        ...doc.elements, line('hidden', [[200, 200], [1200, 200]], false, { layerId: 'old' }),
        { id: 'note', type: 'text', layerId: 'notes', x: 300, y: 300, rotation: 0, text: 'ask Rahim', sizeMm: 40, align: 'start', bold: false, color: 'line' },
      ],
    };
    expect(factsOf(secret)).toEqual(factsOf(doc));
    expect(printed(secret)(700, 200)).toBe(false);
    expect(exportSvg(secret)).not.toContain('Rahim');
    expect(exportDxf(secret)).toBe(exportDxf(doc));
  });

  it.each(PROFILES.map((p) => [p.id, p] as const))('no distance is said to be below zero, whatever sticks out: %s', (_, profile) => {
    for (const { id } of EXAMPLES) {
      const doc = example(id);
      const report = checkTrack({ ...doc, board: { ...doc.board, widthMm: doc.board.widthMm / 2, heightMm: doc.board.heightMm / 3 } }, profile);
      const said = [...problemsOf(report).flatMap((p) => [p.detail, ...p.places.flatMap((f) => [f.detail, f.value])]), ...report.rules.map((r) => r.measured)];
      expect(said.filter((text) => /(^|\s)-\d/.test(text ?? '')), id).toEqual([]);
    }
  });

  it('damaged and absurd files are refused or repaired, never opened as they are', () => {
    const good = writeDocument(example('straight'));
    const file = JSON.parse(good);
    const read = (change: object) => parseDocumentText(JSON.stringify({ ...file, ...change }));
    for (const text of ['', '{', 'null', '[]', '{"format":"trackforge"}']) expect(parseDocumentText(text).ok, text).toBe(false);
    const huge = read({ board: { ...file.board, widthMm: 1e300 }, elements: [{ ...file.elements[0], shape: { closed: false, nodes: [{ id: 'a', x: 1e300, y: 'NaN' }, { id: 'b', x: null, y: 0 }] } }] });
    if (huge.ok) {
      expect(huge.doc.board.widthMm).toBeLessThanOrEqual(100_000);
      for (const p of trackPaths(huge.doc)) expect(Number.isFinite(p.path.length)).toBe(true);
    }
    expect(parseDocumentText(good)).toMatchObject({ ok: true, doc: file });
  });
});

describe('the same track', () => {
  it('has the same route for every robot, and a different time', () => {
    const doc = example('sprint');
    const [slow, , fast] = ROBOT_PRESETS.map((robot) => ({ ...doc, robot }));
    expect(findRoute(slow).legs).toEqual(findRoute(fast).legs);
    expect(factsOf(slow)).toEqual(factsOf(fast));
    // At its top speed of 0.5 m/s the slow robot needs length / 0.5 s, and a little more for setting off.
    const seconds = estimateSpeed(slow)!.seconds;
    expect(seconds).toBeGreaterThan(factsOf(doc).routeMm! / 500);
    expect(seconds).toBeLessThan(factsOf(doc).routeMm! / 500 + 0.5);
    expect(estimateSpeed(fast)!.seconds).toBeLessThan(seconds / 2);
  });

  it('can be right for one rulebook and wrong for the next', () => {
    // A lap with bends of 80 mm: RobotChallenge asks for 75 mm or more, Robotrace for 100 mm.
    const doc = withElements(board(1500, 1200), component('lap', 'rounded', 750, 600, { length: 900, width: 600, corner: 80 }));
    const bends = (id: string) => checkTrack(doc, findProfile(id)).rules.find((r) => r.item.check === 'min-radius')!;
    expect(bends('robotchallenge-2025').outcome).toBe('pass');
    expect(bends('robotrace-ntf').outcome).toBe('problem');
    expect(bends('robotrace-ntf').findings.map((f) => [f.measured, f.limit])).toEqual(Array.from({ length: 4 }, () => [near(80), 100]));
  });
});

describe('outlines to cut along', () => {
  it.each(EXAMPLES.map((e) => [e.id, e] as const))('are closed and as large as the ink: %s', (id, e) => {
    const scene = buildScene(e.build(), { print: true });
    const outlines = outlinesOf(scene)!;
    expect(outlines).not.toBeNull();
    const area = outlines.flatMap((o) => o.loops).reduce((sum, l) => sum + l.reduce((s, p, i) => s + p.x * l[(i + 1) % l.length].y - p.y * l[(i + 1) % l.length].x, 0) / 2, 0);
    const pxPerMm = id === 'large' ? 0.5 : 1;
    const inked = brightnessOf(scene, pxPerMm).data.reduce((sum, v) => sum + 1 - v, 0) / pxPerMm ** 2;
    expect(Math.abs(area / inked - 1)).toBeLessThan(0.002);
  });
});

describe('pages at true size', () => {
  it('cover all ink of a large track, and leave out only empty paper', () => {
    const doc = example('large');
    const scene = buildScene(doc, { print: true, placementMarks: true });
    for (const paperId of ['a4', 'a3']) {
      const plan = planPrint(doc, scene, { ...DEFAULT_PRINT, layout: 'tiles', paperId });
      expect(plan.pages.length + plan.blank, paperId).toBe(plan.rows * plan.cols + 1);
      expect(plan.blank).toBeGreaterThan(0);
    }
  });

  it('put a small track on one page', () => {
    const doc = example('small');
    expect(planPrint(doc, buildScene(doc, { print: true }), { ...DEFAULT_PRINT, layout: 'tiles' })).toMatchObject({ rows: 1, cols: 1, blank: 0 });
  });
});

it('every example is one of those the audit of the first version asked for, and is found by its name', () => {
  expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(EXAMPLES.length);
  for (const { id } of EXAMPLES) expect(findPath(example(id), trackPaths(example(id))[0].id)).toBeDefined();
});
