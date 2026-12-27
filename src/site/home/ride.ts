/** How the robot on the home page moves along its line. It has no clock and no page, so it can be tested. */
import { type ResolvedPath, pointAtS } from '@/core/geometry/path';
import { type Vec, clamp, wrapAngle } from '@/core/geometry/vec';

/** Speed at which it drives when it has little to catch up, mm/s. */
const CRUISE = 950;
const ACCELERATION = 3800;
/** However far the page was scrolled, it arrives after about this many seconds. */
const CATCH_UP_S = 0.9;
/** How quickly it turns towards the line in front of it. */
const TURN_RATE = 16;
const SAMPLE_MM = 20;

export interface Ride {
  /** Distance along the line. */
  readonly s: number;
  /** mm/s, negative on the way back. */
  readonly speed: number;
  /** Radians. */
  readonly angle: number;
  readonly point: Vec;
}

/** Direction from the wheels to the sensors, both on the line. */
function aim(path: ResolvedPath, s: number, back: boolean, ahead: number): number {
  const at = clamp(s, 0, path.length);
  const to = clamp(at + (back ? -ahead : ahead), 0, path.length);
  if (Math.abs(to - at) < 1) {
    const { tangent } = pointAtS(path, at);
    return Math.atan2(back ? -tangent.y : tangent.y, back ? -tangent.x : tangent.x);
  }
  const [p, q] = [pointAtS(path, at).point, pointAtS(path, to).point];
  return Math.atan2(q.y - p.y, q.x - p.x);
}

export function startRide(path: ResolvedPath, s: number, ahead: number): Ride {
  const at = clamp(s, 0, path.length);
  return { s: at, speed: 0, angle: aim(path, at, false, ahead), point: pointAtS(path, at).point };
}

/** One step of `dt` seconds towards `goal`. */
export function ride(path: ResolvedPath, now: Ride, goal: number, dt: number, ahead: number): Ride {
  const rest = clamp(goal, 0, path.length) - now.s;
  const far = Math.abs(rest);
  const most = Math.max(CRUISE, far / CATCH_UP_S);
  // Power and brakes grow with the speed, so that a long way back is not a long wait.
  const power = Math.max(ACCELERATION, (most * most) / 420);
  const wanted = Math.sign(rest) * Math.min(most, Math.sqrt(2 * power * far));
  let speed = now.speed + clamp(wanted - now.speed, -power * dt, power * dt);
  let s = now.s + speed * dt;
  if (far < 0.5 || (goal - now.s) * (goal - s) <= 0) {
    s = clamp(goal, 0, path.length);
    speed = 0;
  }
  const target = aim(path, s, speed < 0 || (speed === 0 && now.speed < 0), ahead);
  const angle = now.angle + wrapAngle(target - now.angle) * (1 - Math.exp(-dt * TURN_RATE));
  return { s, speed, angle, point: pointAtS(path, s).point };
}

export const isParked = (r: Ride, path: ResolvedPath, goal: number, ahead: number): boolean =>
  r.speed === 0 && Math.abs(r.s - clamp(goal, 0, path.length)) < 0.5 && Math.abs(wrapAngle(aim(path, r.s, false, ahead) - r.angle)) < 0.01;

/**
 * For a height on the page: how far along the line the robot should be. The line also goes up again
 * and sideways. The robot has arrived when it reaches this height for the first time.
 */
export function heights(path: ResolvedPath): (y: number) => number {
  const n = Math.max(2, Math.ceil(path.length / SAMPLE_MM));
  const lowest = new Float64Array(n + 1);
  let low = -Infinity;
  for (let i = 0; i <= n; i++) {
    low = Math.max(low, pointAtS(path, (path.length * i) / n).point.y);
    lowest[i] = low;
  }
  return (y) => {
    let [a, b] = [0, n];
    while (a < b) {
      const m = (a + b) >> 1;
      if (lowest[m] >= y) b = m;
      else a = m + 1;
    }
    return (path.length * a) / n;
  };
}
