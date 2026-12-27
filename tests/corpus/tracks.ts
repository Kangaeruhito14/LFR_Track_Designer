/**
 * Example tracks with known answers.
 *
 * Every number in `truth` was worked out by hand from the drawing, as a formula where there is one,
 * and never copied from the program. When a test fails here, the program has changed its mind about
 * something that has not changed.
 */
import { findPath } from '@/core/document/paths';
import type { TrackDocument } from '@/core/document/types';
import { nearestOnPath } from '@/core/geometry/path';
import type { RouteStatus } from '@/core/topology/route';
import { add, board, component, gap, line, marker, node, path, prop, withElements } from '../support/build';

export interface Truth {
  /** The middle lines of everything drawn, added up, mm. */
  readonly ink: number;
  readonly route: RouteStatus;
  /** Once round, from a gate back to the same gate. */
  readonly lap?: true;
  /** From start to finish, or once round, mm. */
  readonly routeMm?: number;
  /** Radius of the tightest bend. Null when there is none. */
  readonly tightest: number | null;
  /** Corners without a radius. */
  readonly corners: number;
  /** Box around the middle lines: left, top, right, bottom. */
  readonly box: readonly [number, number, number, number];
  readonly junctions: number;
  readonly looseEnds: number;
  /** Pieces that do not hang together. */
  readonly parts: number;
  readonly bridged?: number;
  /** What the general suggestions find, without mere hints: the check and the number of places. */
  readonly problems: Readonly<Record<string, number>>;
  /** Pages of A4 at true size: rows and columns. */
  readonly a4: readonly [rows: number, columns: number];
}

export interface Example {
  readonly id: string;
  readonly about: string;
  readonly build: () => TrackDocument;
  readonly truth: Truth;
}

type Corner = readonly [x: number, y: number, radius?: number];
const rounded = (id: string, corners: readonly Corner[], closed = false) =>
  path(id, corners.map(([x, y, radius], i) => node(`n${i}`, x, y, radius ? { radius } : {})), closed);

const start = (pathId: string, s: number, extra = {}) => (d: TrackDocument) => marker(d, 'start', 'start', pathId, s, extra);
const finish = (pathId: string, s: number, extra = {}) => (d: TrackDocument) => marker(d, 'finish', 'finish', pathId, s, extra);
const gate = (pathId: string, s: number) => (d: TrackDocument) => marker(d, 'gate', 'startFinish', pathId, s, { alongMm: 20, acrossMm: 200 });
/** Distance along a line of the place nearest to a point. */
const along = (d: TrackDocument, pathId: string, x: number, y: number) => nearestOnPath(findPath(d, pathId)!.path, { x, y })!.s;

/** What a rounded right angle saves against a sharp one. */
const saves = (radius: number) => radius * (2 - Math.PI / 2);

// ── The figure eight: a bow tie of 800 × 800 mm, its four corners turn by 135° with a radius of 150 mm. ──
const EIGHT_TANGENT = 150 * Math.tan((67.5 * Math.PI) / 180);
const EIGHT_LENGTH = 2 * 800 * Math.SQRT2 + 2 * 800 - 4 * (2 * EIGHT_TANGENT - 150 * (0.75 * Math.PI));
/** It starts where it crosses itself, so the second time through is exactly half way. */
const eight = () => withElements(board(1600, 1400), rounded('lap', [[800, 700], [1200, 1100, 150], [1200, 300, 150], [400, 1100, 150], [400, 300, 150]], true));
const EIGHT_BOX = [400, 300 + EIGHT_TANGENT - 150, 1200, 1100 - EIGHT_TANGENT + 150] as const;

// ── The S: two arcs of 400 mm that shift the line by 300 mm. ──
const S_ANGLE = Math.acos(1 - 300 / 800);
const S_TANGENT = 400 * Math.tan(S_ANGLE / 2);

const hairpin = (radius: number, problems: Truth['problems']): Example => ({
  id: `hairpin ${radius}`,
  about: `A hairpin with a radius of ${radius} mm`,
  build: () => add(withElements(board(1400, 1000), rounded('a', [[300, 300], [1000, 300, radius], [1000, 300 + 2 * radius, radius], [300, 300 + 2 * radius]])), start('a', 0), finish('a', 2 * (700 - radius) + Math.PI * radius)),
  truth: {
    ink: 2 * (700 - radius) + Math.PI * radius, route: 'reached', routeMm: 2 * (700 - radius) + Math.PI * radius,
    tightest: radius, corners: 0, box: [300, 300, 1000, 300 + 2 * radius], junctions: 0, looseEnds: 2, parts: 1, problems, a4: [4, 8],
  },
});

const sprint = () => withElements(board(1400, 1000), rounded('a', [[200, 200], [1200, 200, 200], [1200, 800, 200], [200, 800]]));
const SPRINT = 2600 - 2 * saves(200);

const plain = () => withElements(board(1400, 1000), line('a', [[200, 500], [1200, 500]]));
const PLAIN: Truth = {
  ink: 1000, route: 'reached', routeMm: 800, tightest: null, corners: 0, box: [200, 500, 1200, 500], junctions: 0, looseEnds: 2, parts: 1, problems: {}, a4: [4, 8],
};

export const EXAMPLES: readonly Example[] = [
  {
    id: 'straight', about: 'A straight line with start and finish',
    build: () => add(plain(), start('a', 100), finish('a', 900)),
    truth: PLAIN,
  },
  {
    id: 'oval', about: 'An oval',
    build: () => add(withElements(board(1600, 900), rounded('lap', [[300, 150, 300], [1300, 150, 300], [1300, 750, 300], [300, 750, 300]], true)), gate('lap', 100)),
    truth: {
      ink: 800 + 600 * Math.PI, route: 'reached', lap: true, routeMm: 800 + 600 * Math.PI, tightest: 300, corners: 0, box: [300, 150, 1300, 750],
      junctions: 0, looseEnds: 0, parts: 1, problems: {}, a4: [5, 6],
    },
  },
  {
    id: 'eight', about: 'A figure eight that crosses itself on the mat',
    build: () => add(eight(), gate('lap', 100)),
    truth: {
      ink: EIGHT_LENGTH, route: 'reached', lap: true, routeMm: EIGHT_LENGTH, tightest: 150, corners: 0, box: EIGHT_BOX,
      junctions: 1, looseEnds: 0, parts: 1, bridged: 0, problems: {}, a4: [8, 6],
    },
  },
  {
    id: 'eight with bridge', about: 'The same figure eight with a bridge where it crosses',
    build: () => add(eight(), gate('lap', 100), (d) => prop(d, 'bridge', 'bridge', 'lap', EIGHT_LENGTH / 2)),
    truth: {
      ink: EIGHT_LENGTH, route: 'reached', lap: true, routeMm: EIGHT_LENGTH, tightest: 150, corners: 0, box: EIGHT_BOX,
      junctions: 0, looseEnds: 0, parts: 1, bridged: 1, problems: {}, a4: [8, 6],
    },
  },
  // Below 75 mm the bend is too tight, and below 50 mm its legs are too close as well.
  hairpin(40, { 'min-radius': 1, 'line-spacing': 1 }),
  hairpin(60, { 'min-radius': 1 }),
  hairpin(150, {}),
  {
    id: 's-bend', about: 'A long S that shifts the line by 300 mm, without a corner',
    build: () => {
      const run = 2 * S_TANGENT * Math.cos(S_ANGLE);
      return add(withElements(board(1400, 1000), rounded('a', [[200, 300], [600, 300, 400], [600 + run, 600, 400], [1000 + run, 600]])), start('a', 0), finish('a', 800));
    },
    truth: {
      ink: 2 * (400 - S_TANGENT) + 2 * 400 * S_ANGLE, route: 'reached', routeMm: 800, tightest: 400, corners: 0,
      box: [200, 300, 1000 + 2 * S_TANGENT * Math.cos(S_ANGLE), 600], junctions: 0, looseEnds: 2, parts: 1, problems: {}, a4: [4, 8],
    },
  },
  {
    id: 'serpentine', about: 'Six rows, 90 mm apart',
    build: () => {
      const d = withElements(board(1500, 1100), component('s', 'serpentine', 300, 300, { rows: 6, length: 900, spacing: 90 }));
      return add(d, start('s/0', 0), finish('s/0', findPath(d, 's/0')!.path.length));
    },
    truth: {
      ink: 6 * 900 + 5 * Math.PI * 45, route: 'reached', routeMm: 6 * 900 + 5 * Math.PI * 45, tightest: 45, corners: 0, box: [255, 300, 1245, 750],
      junctions: 0, looseEnds: 2, parts: 1, problems: { 'min-radius': 5, 'line-spacing': 5 }, a4: [6, 6],
    },
  },
  {
    // Half circles of 55, 165, 275, 385 and 495 mm, on the way in and again on the way out.
    id: 'spiral', about: 'A spiral whose rings are 110 mm apart',
    build: () => {
      const d = withElements(board(1600, 1400), component('s', 'spiral', 800, 1250, { halves: 5, spacing: 110, lead: 0 }));
      return add(d, start('s/0', 0), finish('s/0', findPath(d, 's/0')!.path.length));
    },
    truth: {
      ink: 2 * Math.PI * (55 + 165 + 275 + 385 + 495), route: 'reached', routeMm: 2 * Math.PI * (55 + 165 + 275 + 385 + 495), tightest: 55, corners: 0,
      box: [305, 150, 1295, 1250], junctions: 0, looseEnds: 2, parts: 1, problems: { 'min-radius': 2 }, a4: [8, 6],
    },
  },
  {
    id: 'tee', about: 'A side branch that a robot passes',
    build: () => add(withElements(board(1400, 1000), line('a', [[200, 500], [1200, 500]]), line('b', [[700, 500], [700, 900]])), start('a', 100), finish('a', 900)),
    truth: { ...PLAIN, ink: 1400, box: [200, 500, 1200, 900], junctions: 1, looseEnds: 3 },
  },
  {
    id: 'fork', about: 'Two branches, 26.6° to the left and to the right',
    build: () => add(withElements(board(1400, 1000), line('a', [[200, 500], [700, 500]]), line('b', [[700, 500], [1100, 300]]), line('c', [[700, 500], [1100, 700]])), start('a', 100), finish('b', 400)),
    truth: {
      ink: 500 + 2 * Math.hypot(400, 200), route: 'reached', routeMm: 800, tightest: null, corners: 0, box: [200, 300, 1100, 700],
      junctions: 1, looseEnds: 3, parts: 1, problems: {}, a4: [4, 8],
    },
  },
  {
    id: 'cross', about: 'Two lines that cross at a right angle',
    build: () => add(withElements(board(1400, 1000), line('a', [[200, 500], [1200, 500]]), line('b', [[700, 200], [700, 800]])), start('a', 100), finish('a', 900)),
    truth: { ...PLAIN, ink: 1600, box: [200, 200, 1200, 800], junctions: 1, looseEnds: 4 },
  },
  {
    id: 'sprint', about: 'An open track with start and finish at its ends',
    build: () => add(sprint(), start('a', 0), finish('a', SPRINT)),
    truth: {
      ink: SPRINT, route: 'reached', routeMm: SPRINT, tightest: 200, corners: 0, box: [200, 200, 1200, 800],
      junctions: 0, looseEnds: 2, parts: 1, problems: {}, a4: [4, 8],
    },
  },
  {
    id: 'lap', about: 'A closed lap with a gate and four different corners',
    build: () => add(withElements(board(1400, 1000), rounded('lap', [[200, 150, 100], [1200, 150, 150], [1200, 850, 200], [200, 850, 250]], true)), gate('lap', 500)),
    truth: {
      ink: 3400 - saves(100 + 150 + 200 + 250), route: 'reached', lap: true, routeMm: 3400 - saves(100 + 150 + 200 + 250), tightest: 100, corners: 0, box: [200, 150, 1200, 850],
      junctions: 0, looseEnds: 0, parts: 1, problems: {}, a4: [4, 8],
    },
  },
  {
    id: 'lap without a finish', about: 'A closed lap that has only a start',
    build: () => add(withElements(board(1400, 1000), rounded('lap', [[200, 150, 200], [1200, 150, 200], [1200, 850, 200], [200, 850, 200]], true)), start('lap', 500)),
    truth: {
      ink: 3400 - 4 * saves(200), route: 'lap', lap: true, routeMm: 3400 - 4 * saves(200), tightest: 200, corners: 0, box: [200, 150, 1200, 850],
      junctions: 0, looseEnds: 0, parts: 1, problems: {}, a4: [4, 8],
    },
  },
  {
    id: 'crosses itself twice', about: 'One line that crosses itself twice',
    build: () => add(withElements(board(1600, 1100), line('a', [[200, 400], [1400, 400], [1400, 800], [600, 800], [600, 200], [1000, 200], [1000, 600]])), start('a', 100), finish('a', 3700)),
    truth: {
      ink: 3800, route: 'reached', routeMm: 3600, tightest: null, corners: 5, box: [200, 200, 1400, 800],
      junctions: 2, looseEnds: 2, parts: 1, problems: {}, a4: [6, 6],
    },
  },
  {
    // The second line ends at a slant. Its lower corner is 10 mm × cos 45° further down, 93 mm from the edge instead of 100.
    id: 'touching', about: 'Two strokes: the second ends exactly on the first',
    build: () => add(withElements(board(1400, 1000), line('a', [[200, 500], [1200, 500]]), line('b', [[300, 900], [700, 500]])), start('a', 100), finish('a', 900)),
    truth: { ...PLAIN, ink: 1000 + 400 * Math.SQRT2, box: [200, 500, 1200, 900], junctions: 1, looseEnds: 3, problems: { 'edge-distance': 1 } },
  },
  {
    // The line is 20 mm wide, so its edge is at 510, and the other line begins at 515.
    id: 'nearly touching', about: 'Two strokes with 5 mm of white between them',
    build: () => add(withElements(board(1400, 1000), line('a', [[200, 500], [1200, 500]]), line('b', [[700, 515], [700, 900]])), start('a', 100), finish('a', 900)),
    truth: { ...PLAIN, ink: 1385, box: [200, 500, 1200, 900], junctions: 0, looseEnds: 4, parts: 2, problems: { 'near-miss': 1, island: 1 } },
  },
  {
    id: 'island', about: 'A track, and a ring that nothing leads to',
    build: () => add(withElements(sprint(), component('ring', 'circle', 600, 500, { radius: 100 })), start('a', 0), finish('a', SPRINT)),
    truth: {
      ink: SPRINT + 200 * Math.PI, route: 'reached', routeMm: SPRINT, tightest: 100, corners: 0, box: [200, 200, 1200, 800],
      junctions: 0, looseEnds: 2, parts: 2, problems: { island: 1 }, a4: [4, 8],
    },
  },
  {
    id: 'gap', about: 'A gap of 120 mm. The route goes on through it',
    build: () => add(plain(), start('a', 100), finish('a', 900), (d) => gap(d, 'gap', 'a', 500, 120)),
    truth: PLAIN,
  },
  {
    id: 'width', about: '300 mm of the line are 40 mm wide instead of 20 mm',
    build: () => add(plain(), start('a', 100), finish('a', 900), (d) => ({ ...gap(d, 'wide', 'a', 500, 300), kind: 'width' as const, widthMm: 40 })),
    truth: PLAIN,
  },
  {
    id: 'obstacle', about: 'A box of 200 × 100 mm on the line, 450 mm from the edge of the board',
    build: () => add(plain(), start('a', 100), finish('a', 900), (d) => prop(d, 'box', 'obstacle', 'a', 500, { alongMm: 200, acrossMm: 100 })),
    truth: PLAIN,
  },
  {
    // Its middle is 5 mm inside the board, half of its width is 10 mm.
    id: 'over the edge', about: 'A line that sticks out of the board by 5 mm',
    build: () => add(withElements(board(1400, 1000), line('a', [[200, 5], [1200, 5]])), start('a', 100), finish('a', 900)),
    truth: { ...PLAIN, box: [200, 5, 1200, 5], problems: { board: 1, 'edge-distance': 1 } },
  },
  {
    id: 'large', about: 'A lap of 5 × 3 m on a board of 6 × 4 m',
    build: () => add(withElements(board(6000, 4000), rounded('lap', [[500, 500, 500], [5500, 500, 500], [5500, 3500, 500], [500, 3500, 500]], true)), gate('lap', 1000)),
    truth: {
      ink: 16_000 - 4 * saves(500), route: 'reached', lap: true, routeMm: 16_000 - 4 * saves(500), tightest: 500, corners: 0, box: [500, 500, 5500, 3500],
      junctions: 0, looseEnds: 0, parts: 1, problems: {}, a4: [15, 33],
    },
  },
  {
    id: 'small', about: 'A track that fits on one page',
    build: () => {
      const d = withElements({ ...board(190, 130), line: { widthMm: 5, color: '#000000' } }, rounded('lap', [[25, 25, 20], [165, 25, 20], [165, 105, 20], [25, 105, 20]], true));
      return add(d, (e) => marker(e, 'gate', 'startFinish', 'lap', 60, { alongMm: 3, acrossMm: 20 }));
    },
    truth: {
      ink: 440 - 4 * saves(20), route: 'reached', lap: true, routeMm: 440 - 4 * saves(20), tightest: 20, corners: 0, box: [25, 25, 165, 105],
      junctions: 0, looseEnds: 0, parts: 1,
      // A desk track is far below the suggestions for real mats: line 5 mm, bends 20 mm, sides 80 mm apart, 22.5 mm to the edge.
      problems: { 'line-width': 1, 'min-radius': 4, 'line-spacing': 1, 'edge-distance': 1 }, a4: [1, 1],
    },
  },
  {
    id: 'no way to the finish', about: 'A branch, two dead ends, and the finish on a line of its own',
    build: () => add(withElements(board(1400, 1000), line('a', [[200, 500], [800, 500]]), line('b', [[500, 500], [500, 850]]), line('c', [[1100, 300], [1100, 800]])), start('a', 100), finish('c', 400)),
    truth: {
      ink: 600 + 350 + 500, route: 'dead-end', tightest: null, corners: 0, box: [200, 300, 1100, 850],
      junctions: 1, looseEnds: 5, parts: 2, problems: { route: 1, island: 1 }, a4: [4, 8],
    },
  },
  {
    id: 'bridge in the wrong place', about: 'The figure eight with a bridge that stands beside the crossing',
    build: () => add(eight(), gate('lap', 100), (d) => prop(d, 'bridge', 'bridge', 'lap', along(d, 'lap', 900, 800), { alongMm: 100 })),
    truth: {
      ink: EIGHT_LENGTH, route: 'reached', lap: true, routeMm: EIGHT_LENGTH, tightest: 150, corners: 0, box: EIGHT_BOX,
      junctions: 1, looseEnds: 0, parts: 1, bridged: 0, problems: { bridge: 1 }, a4: [8, 6],
    },
  },
];

export const example = (id: string): TrackDocument => {
  const found = EXAMPLES.find((e) => e.id === id);
  if (!found) throw new Error(`There is no example called ${id}.`);
  return found.build();
};
