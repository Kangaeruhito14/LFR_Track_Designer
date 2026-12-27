/** What a robot looks like from above. The origin is the middle of the wheel axle, and it faces along x. */
import { type RobotProfile } from './profile';
import { sensorOffsets } from './drive';

export interface RobotShape {
  readonly body: { readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly rx: number };
  readonly wheels: readonly RobotShape['body'][];
  readonly sensors: readonly { readonly cx: number; readonly cy: number; readonly r: number }[];
}

export function robotShape(robot: RobotProfile): RobotShape {
  const { lengthMm: l, widthMm: w } = robot;
  return {
    body: { x: robot.sensorAheadMm - l, y: -w / 2, width: l, height: w, rx: Math.min(w, l) * 0.16 },
    wheels: [-1, 1].map((side) => ({ x: -l * 0.16, y: (side * robot.wheelGapMm) / 2 - w * 0.06, width: l * 0.32, height: w * 0.12, rx: w * 0.03 })),
    sensors: sensorOffsets(robot).map((cy) => ({ cx: robot.sensorAheadMm - 6, cy, r: Math.min(robot.sensorPitchMm * 0.38, 7) })),
  };
}
