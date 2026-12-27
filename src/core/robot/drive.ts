/**
 * A test drive: a simulated robot that follows the printed line with its sensors.
 *
 * The model is a two-wheeled robot with a straight bar of reflective sensors. It knows the track
 * (which way to go at junctions, and where to slow down), but it can only stay on course by seeing
 * the line. Where the route turns off at a junction, it rolls on until its wheels stand on the junction
 * and turns on the spot, as most real robots do. Its wheels speed up and brake at a limited rate, and it cannot turn tighter than its grip
 * allows. It shows where a design is hard. It does not predict the lap time of a real robot.
 *
 * Objects on the track are ignored, and so are height differences.
 */
import { type CoursePoint, estimateSpeed } from '../analysis/course';
import { luminance } from '../color';
import { addElements } from '../document/edit';
import { anchorAt, findPath, poseOf } from '../document/paths';
import type { SpanElement, TrackDocument } from '../document/types';
import { type Vec, addScaled, clamp, dot, fromAngle, right, sub, toRad, turnBetween } from '../geometry/vec';
import { type BrightnessMap, brightnessOf } from '../raster';
import { buildScene } from '../scene/build';
import { type Route, findRoute } from '../topology/route';
import type { RobotProfile } from './profile';

export interface DriveFrame {
  /** Seconds since the start. */
  readonly t: number;
  /** Middle of the wheel axle. */
  readonly x: number;
  readonly y: number;
  /** Radians. */
  readonly heading: number;
  /** m/s */
  readonly speed: number;
  /** How far along the course the sensor bar is. */
  readonly s: number;
  /** Darkness each sensor sees, 0 to 1, left to right. */
  readonly sensors: readonly number[];
}

export interface DriveResult {
  readonly status: 'finished' | 'lost' | 'stuck' | 'no-route';
  readonly frames: readonly DriveFrame[];
  readonly seconds: number;
  /** The last place on the line the robot reached before it lost it. */
  readonly lostAt?: Vec;
  readonly lostS?: number;
  /** Largest distance between the sensor bar and the line, mm, for every 50 mm of the course. */
  readonly strain: readonly number[];
  readonly courseMm: number;
}

/** How hard a robot is driven unless someone says otherwise, as a share of what its tyres can hold. */
export const DEFAULT_PACE = 0.85;

export interface DriveOptions {
  readonly robot?: RobotProfile;
  /** How hard it is driven: 1 is the limit of grip and motors, and leaves nothing to spare. */
  readonly pace?: number;
}

export const STRAIN_STEP_MM = 50;
const DT = 0.001;
const FRAME_EVERY = 16;
const LONGEST_S = 600;
/** One brightness value per 2 mm, less on very large boards. */
const PX_PER_MM = 0.5;
const MOST_PIXELS = 24_000_000;

/** What lies on the floor, and what lies on bridges. Only one of them is under the robot. */
interface Floor {
  readonly ground: BrightnessMap;
  readonly deck: BrightnessMap | null;
  readonly decks: readonly { readonly pathId: string; readonly from: number; readonly to: number; readonly loop: number }[];
}

function floorOf(doc: TrackDocument): Floor {
  const area = doc.board.widthMm * doc.board.heightMm;
  const scale = Math.min(PX_PER_MM, Math.sqrt(MOST_PIXELS / area));
  const options = { print: true, placementMarks: false };
  const bridges = doc.elements.flatMap((e) => {
    if (e.type !== 'prop' || e.kind !== 'bridge' || e.hidden) return [];
    const on = poseOf(doc, e)?.on;
    return on ? [{ on, lengthMm: e.alongMm }] : [];
  });
  if (bridges.length === 0) return { ground: brightnessOf(buildScene(doc, options), scale), deck: null, decks: [] };

  // On the ground, the line is missing where a bridge carries it.
  const gaps = bridges.map(({ on, lengthMm }, i): SpanElement => ({
    id: `deck-${i}`, type: 'span', kind: 'gap', layerId: doc.layers[0].id, at: anchorAt(on.path, on.s), lengthMm,
  }));
  const carried = new Set(bridges.map((b) => b.on.path.elementId));
  const above = { ...doc, elements: doc.elements.filter((e) => carried.has(e.id)) };
  return {
    ground: brightnessOf(buildScene(addElements(doc, gaps), options), scale),
    deck: brightnessOf(buildScene(above, options), scale),
    decks: bridges.map(({ on, lengthMm }) => ({
      pathId: on.path.id, from: on.s - lengthMm / 2, to: on.s + lengthMm / 2, loop: on.path.path.closed ? on.path.path.length : 0,
    })),
  };
}

const floors = new WeakMap<TrackDocument, Floor>();

/** Offsets of the sensors from the middle of the bar, left to right, mm. */
export const sensorOffsets = (robot: RobotProfile): number[] =>
  Array.from({ length: robot.sensorCount }, (_, i) => (i - (robot.sensorCount - 1) / 2) * robot.sensorPitchMm);

/** Finds the course point at a distance by position, since points are almost evenly spaced. */
class Course {
  constructor(readonly points: readonly CoursePoint[], readonly speeds: readonly number[]) {}
  get length(): number {
    return this.points[this.points.length - 1].s;
  }
  index(s: number): number {
    let lo = 0;
    let hi = this.points.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (this.points[m].s <= s) lo = m;
      else hi = m - 1;
    }
    return lo;
  }
  /** The course goes on straight past its end, so the bar has something to look for. */
  at(s: number): { point: Vec; heading: Vec } {
    const i = this.index(s);
    const p = this.points[i];
    return { point: addScaled(p.point, p.heading, s - p.s), heading: p.heading };
  }
  slowest(from: number, to: number): number {
    let v = Infinity;
    for (let i = this.index(from); i < this.points.length && this.points[i].s <= to; i++) v = Math.min(v, this.speeds[i]);
    return v;
  }
  /** Nearest point of the course to p, looking only a little way back and ahead. */
  track(p: Vec, s: number, back: number, ahead: number): number {
    let best = s;
    let bestD = Infinity;
    for (let i = this.index(Math.max(0, s - back)); i < this.points.length - 1 && this.points[i].s <= s + ahead; i++) {
      const a = this.points[i];
      const b = this.points[i + 1];
      const d = sub(b.point, a.point);
      const l2 = dot(d, d);
      const t = l2 < 1e-9 ? 0 : clamp(dot(sub(p, a.point), d) / l2, 0, 1);
      const q = { x: a.point.x + d.x * t, y: a.point.y + d.y * t };
      const dist2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
      if (dist2 < bestD - 1e-9) {
        bestD = dist2;
        best = a.s + (b.s - a.s) * t;
      }
    }
    return best;
  }
}

/** Turns at least this sharp are made on the spot when they are at a junction, degrees. */
const PIVOT_DEG = 60;

interface Pivot {
  readonly s: number;
  readonly point: Vec;
  readonly heading: Vec;
}

/** Places where the route turns off sharply at a junction, in the order of travel. */
function pivotsOf(course: readonly CoursePoint[], route: Route): Pivot[] {
  const pivots: Pivot[] = [];
  for (let i = 1; i < course.length; i++) {
    const [a, b] = [course[i - 1], course[i]];
    if (Math.abs(turnBetween(a.heading, b.heading)) < toRad(PIVOT_DEG)) continue;
    if (route.decisions.some((d) => Math.hypot(d.point.x - a.point.x, d.point.y - a.point.y) < 6)) {
      pivots.push({ s: a.s, point: a.point, heading: course[Math.min(i + 1, course.length - 1)].heading });
    }
  }
  return pivots;
}

/** The middle of the dark patch closest to where the line should be, or null when nothing is dark. */
function findLine(dark: readonly number[], offsets: readonly number[], expected: number): number | null {
  let best: number | null = null;
  let i = 0;
  while (i < dark.length) {
    if (dark[i] < 0.25) {
      i++;
      continue;
    }
    let sum = 0;
    let weight = 0;
    let from = offsets[i];
    let to = from;
    for (; i < dark.length && dark[i] >= 0.25; i++) {
      sum += dark[i] * offsets[i];
      weight += dark[i];
      to = offsets[i];
    }
    // A wide patch is a junction or a start box. Steer for the expected place inside it.
    const middle = to - from > 45 ? clamp(expected, from, to) : sum / weight;
    if (best === null || Math.abs(middle - expected) < Math.abs(best - expected)) best = middle;
    from = to;
  }
  return best;
}

export function drive(doc: TrackDocument, options: DriveOptions = {}): DriveResult {
  const robot = options.robot ?? doc.robot;
  const pace = clamp(options.pace ?? DEFAULT_PACE, 0.1, 1.2);
  const route: Route = findRoute(doc);
  const estimate = route.status === 'reached' || route.status === 'lap' ? estimateSpeed(doc, robot, route) : null;
  const nothing = { frames: [], seconds: 0, strain: [], courseMm: 0 };
  if (!estimate || !findPath(doc, estimate.course[0].pathId)) return { status: 'no-route', ...nothing };

  let floor = floors.get(doc);
  if (!floor) floors.set(doc, (floor = floorOf(doc)));
  const course = new Course(estimate.course, estimate.speeds);
  const offsets = sensorOffsets(robot);
  const halfBar = offsets[offsets.length - 1];
  const board = luminance(doc.board.color);
  const span = luminance(doc.line.color) - board;
  const darkness = (light: number) => (span === 0 ? 0 : clamp((light - board) / span, 0, 1));

  // The sensor bar stands on the start line. Progress is measured at the bar, because the bar stays on
  // the line while the wheels cut every corner.
  const first = course.at(0);
  let pos = addScaled(first.point, first.heading, -robot.sensorAheadMm);
  let angle = Math.atan2(first.heading.y, first.heading.x);
  let v = 0;
  let w = 0;
  let s = 0;
  let unseen = 0;
  let steer = 0;
  let still = 0;
  const pivots = pivotsOf(course.points, route);
  let next = 0;
  const frames: DriveFrame[] = [];
  const strain = new Array<number>(Math.ceil(course.length / STRAIN_STEP_MM) + 1).fill(0);
  const done = (status: DriveResult['status'], t: number, lostAt?: Vec): DriveResult =>
    ({ status, frames, seconds: t, strain, courseMm: course.length, ...(lostAt ? { lostAt, lostS: s } : {}) });

  const onDeck = (at: number): boolean => {
    if (floor.decks.length === 0) return false;
    const p = course.points[course.index(at)];
    return floor.decks.some((d) => d.pathId === p.pathId && [0, d.loop, -d.loop].some((o) => p.pathS + o >= d.from && p.pathS + o <= d.to));
  };

  for (let step = 0; step * DT < LONGEST_S; step++) {
    const t = step * DT;
    const ahead = fromAngle(angle);
    const side = right(ahead);
    const bar = addScaled(pos, ahead, robot.sensorAheadMm);
    const before = s;
    s = course.track(bar, s, 0, 80);
    still = s - before > 1e-4 ? 0 : still + DT;
    const map = floor.deck && onDeck(s) ? floor.deck : floor.ground;
    const seen = offsets.map((o) => {
      const p = addScaled(bar, side, o);
      return p.x < 0 || p.y < 0 || p.x > doc.board.widthMm || p.y > doc.board.heightMm ? 0 : darkness(map.at(p.x, p.y));
    });
    if (step % FRAME_EVERY === 0) {
      frames.push({ t, x: pos.x, y: pos.y, heading: angle, speed: v / 1000, s, sensors: seen.map((d) => Math.round(d * 100) / 100) });
    }

    // On a dark block with a light line, the picture is the other way round.
    const total = seen.reduce((a, b) => a + b, 0);
    const inverted = seen.length > 2 && seen[0] > 0.6 && seen[seen.length - 1] > 0.6 && total < seen.length - 0.7;
    const dark = inverted ? seen.map((d) => 1 - d) : seen;

    const to = sub(course.at(s).point, bar);
    const off = Math.hypot(to.x, to.y);
    const expected = dot(to, side);
    const bend = turnBetween(ahead, course.at(s + 15).heading);
    const line = findLine(dark, offsets, clamp(expected, -halfBar, halfBar));

    let wantV = Math.max(0.12, pace * course.slowest(s, s + 40)) * 1000;
    const pivot = next < pivots.length && s >= pivots[next].s - 1 ? pivots[next] : null;
    if (pivot) {
      unseen = 0;
      const rest = turnBetween(ahead, pivot.heading);
      const roll = dot(sub(pivot.point, pos), ahead);
      if (Math.abs(rest) < toRad(6)) next++;
      const onSpot = roll < 4 || Math.abs(rest) < toRad(PIVOT_DEG - 15);
      wantV = onSpot ? 0 : 150;
      steer = onSpot && v < 60 ? Math.sign(rest) * Infinity : 0;
    } else if (line !== null) {
      unseen = 0;
      // Steer the axle on a circle through the place where the bar sees the line.
      steer = (2 * line) / (Math.max(robot.sensorAheadMm, 20) ** 2 + line * line);
      const wide = Math.abs(line) / Math.max(halfBar, 1);
      if (wide > 0.7) wantV *= 0.6;
    } else {
      unseen += Math.abs(v) * DT + Math.abs(w) * robot.sensorAheadMm * DT;
      if (Math.abs(bend) > toRad(25) || Math.abs(expected) > halfBar + 10) {
        // The line turned away under the bar: stop and turn towards it.
        const way = Math.abs(bend) > toRad(25) ? Math.sign(bend) : Math.sign(expected);
        wantV = 0;
        steer = way * Infinity;
      } else steer = 0;
    }

    // Wheels: limited speed, limited acceleration, limited grip.
    const grip = robot.grip * 1000;
    const wheel = robot.topSpeed * 1000;
    const spin = Math.min((0.45 * wheel) / (robot.wheelGapMm / 2), 9);
    let wantW = Number.isFinite(steer) ? v * steer : Math.sign(steer) * spin;
    if (v > 1) wantW = clamp(wantW, -grip / v, grip / v);
    const dv = robot.acceleration * 1000 * DT;
    const dw = (robot.acceleration * 1000 * DT) / (robot.wheelGapMm / 2);
    v = clamp(v + clamp(wantV - v, -dv, dv), 0, wheel);
    w += clamp(wantW - w, -dw * 1.5, dw * 1.5);

    const middle = fromAngle(angle + (w * DT) / 2);
    pos = addScaled(pos, middle, v * DT);
    angle += w * DT;

    if (!pivot) {
      const cell = Math.min(strain.length - 1, Math.floor(s / STRAIN_STEP_MM));
      strain[cell] = Math.max(strain[cell], Math.min(off, 500));
    }

    if (s >= course.length - 1) return done('finished', t);
    if (off > Math.max(200, halfBar * 3) || unseen > 900) return done('lost', t, course.at(s).point);
    if (still > 3) return done('stuck', t, course.at(s).point);
  }
  return done('stuck', LONGEST_S, course.at(s).point);
}

/** Position at any time, blended between two frames. */
export function frameAt(result: DriveResult, t: number): DriveFrame | null {
  const { frames } = result;
  if (frames.length === 0) return null;
  const i = clamp(Math.floor(t / (FRAME_EVERY * DT)), 0, frames.length - 1);
  const a = frames[i];
  const b = frames[Math.min(i + 1, frames.length - 1)];
  const k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
  const mix = (x: number, y: number) => x + (y - x) * k;
  return { t, x: mix(a.x, b.x), y: mix(a.y, b.y), heading: mix(a.heading, b.heading), speed: mix(a.speed, b.speed), s: mix(a.s, b.s), sensors: a.sensors };
}
