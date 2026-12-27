/**
 * The route as a list of evenly spaced points, and an estimate of how fast a robot could take it.
 *
 * The estimate is a simple model: the robot follows the line perfectly, may not exceed its top
 * speed, slides when it corners too fast, and needs time to speed up and brake. It is meant for
 * comparing designs, not for predicting a lap time.
 */
import { CORNER_DEG } from '../geometry/tolerance';
import { pieceAt, pointAtS } from '../geometry/path';
import { curvatureAt, paramAtLength } from '../geometry/segment';
import { type Vec, scale, toRad, turnBetween } from '../geometry/vec';
import { type TrackPath, trackPaths } from '../document/paths';
import type { TrackDocument } from '../document/types';
import type { RobotProfile } from '../robot/profile';
import { type Route, findRoute } from '../topology/route';

export interface CoursePoint {
  /** Distance from the start. */
  readonly s: number;
  readonly point: Vec;
  readonly heading: Vec;
  /** 1/mm in the direction of travel, positive bends right. */
  readonly curvature: number;
  /** Radians. Present at a sharp corner. */
  readonly corner?: number;
  readonly pathId: string;
  readonly pathS: number;
}

function curvatureOf(path: TrackPath, s: number): number {
  const piece = pieceAt(path.path, s);
  if (!piece || piece.seg.kind === 'line') return 0;
  return curvatureAt(piece.seg, paramAtLength(piece.seg, Math.min(Math.max(s - piece.s0, 0), piece.s1 - piece.s0)));
}

const MAX_POINTS = 100_000;

/** Points along the route, at most `spacing` apart, with every sharp corner included. */
export function courseOf(doc: TrackDocument, route: Route = findRoute(doc), spacing = 5): CoursePoint[] {
  const stepMm = Math.max(spacing, route.lengthMm / MAX_POINTS);
  const paths = new Map(trackPaths(doc).map((p) => [p.id, p]));
  const course: CoursePoint[] = [];
  let travelled = 0;
  for (const leg of route.legs) {
    const path = paths.get(leg.pathId);
    if (!path) continue;
    const forward = leg.to >= leg.from;
    const length = Math.abs(leg.to - leg.from);
    if (length < 1e-9) continue;
    const at = (d: number) => leg.from + (forward ? d : -d);
    const n = Math.max(1, Math.ceil(length / stepMm));
    const stops: { d: number; corner?: number }[] = Array.from({ length: n + 1 }, (_, i) => ({ d: (length * i) / n }));
    for (const c of path.path.corners) {
      if (c.radius > 0 || Math.abs(c.turn) < toRad(CORNER_DEG)) continue;
      for (const s of path.path.closed ? [c.s, c.s + path.path.length] : [c.s]) {
        const d = forward ? s - leg.from : leg.from - s;
        if (d > 1e-6 && d < length - 1e-6) stops.push({ d, corner: forward ? c.turn : -c.turn });
      }
    }
    stops.sort((a, b) => a.d - b.d);
    // Turning off at a junction is a corner too, although neither line has one there.
    const before = course[course.length - 1];
    if (before) {
      const { tangent } = pointAtS(path.path, at(0));
      const turn = turnBetween(before.heading, forward ? tangent : scale(tangent, -1));
      if (Math.abs(turn) > toRad(CORNER_DEG)) stops[0] = { d: 0, corner: turn };
    }
    for (const { d, corner } of stops) {
      if (course.length > 0 && corner === undefined && travelled + d - course[course.length - 1].s < 1e-6) continue;
      const pathS = at(d);
      const { point, tangent } = pointAtS(path.path, pathS);
      course.push({
        s: travelled + d, point, heading: forward ? tangent : scale(tangent, -1), pathId: path.id,
        pathS: path.path.closed ? pathS % path.path.length : pathS,
        curvature: curvatureOf(path, pathS) * (forward ? 1 : -1),
        ...(corner !== undefined ? { corner } : {}),
      });
    }
    travelled += length;
  }
  return course;
}

export interface SpeedEstimate {
  readonly course: readonly CoursePoint[];
  /** m/s at every point of the course. */
  readonly speeds: readonly number[];
  readonly seconds: number;
  readonly averageSpeed: number;
  readonly topSpeed: number;
}

/**
 * The bend a sharp corner is taken as, mm. A right angle is driven around one standing wheel, which
 * is half the wheel gap; gentler corners are wider and sharper ones tighter.
 */
export const cornerRadius = (robot: RobotProfile, turn: number): number =>
  robot.wheelGapMm / 2 / Math.max(Math.tan(Math.min(Math.abs(turn), 3.1) / 2), 1e-6);

export function estimateSpeed(doc: TrackDocument, robot: RobotProfile = doc.robot, route: Route = findRoute(doc)): SpeedEstimate | null {
  const course = courseOf(doc, route);
  if (course.length < 2) return null;
  const speeds = course.map((c) => {
    const radiusMm = c.corner !== undefined ? cornerRadius(robot, c.corner) : c.curvature === 0 ? Infinity : 1 / Math.abs(c.curvature);
    return Math.min(robot.topSpeed, Math.sqrt((robot.grip * radiusMm) / 1000));
  });
  // From a standing start, never gaining speed faster than the motors allow...
  speeds[0] = 0;
  const reach = (v: number, mm: number) => Math.sqrt(v * v + (2 * robot.acceleration * mm) / 1000);
  for (let i = 1; i < speeds.length; i++) speeds[i] = Math.min(speeds[i], reach(speeds[i - 1], course[i].s - course[i - 1].s));
  // ...and braking early enough for what comes next.
  for (let i = speeds.length - 2; i >= 0; i--) speeds[i] = Math.min(speeds[i], reach(speeds[i + 1], course[i + 1].s - course[i].s));
  let seconds = 0;
  for (let i = 1; i < speeds.length; i++) {
    const v = (speeds[i] + speeds[i - 1]) / 2;
    if (v > 0) seconds += (course[i].s - course[i - 1].s) / 1000 / v;
  }
  const length = course[course.length - 1].s / 1000;
  return { course, speeds, seconds, averageSpeed: seconds > 0 ? length / seconds : 0, topSpeed: Math.max(...speeds) };
}
