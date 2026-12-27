/** What the speed estimate and the test drive need to know about a robot. */
export interface RobotProfile {
  readonly name: string;
  readonly lengthMm: number;
  readonly widthMm: number;
  /** Distance between the two driven wheels. */
  readonly wheelGapMm: number;
  /** From the wheel axle forward to the sensor bar. */
  readonly sensorAheadMm: number;
  readonly sensorCount: number;
  /** Distance between neighbouring sensors. */
  readonly sensorPitchMm: number;
  /** m/s */
  readonly topSpeed: number;
  /** m/s², speeding up and braking. */
  readonly acceleration: number;
  /** m/s², sideways, before the tyres slip. */
  readonly grip: number;
}

/**
 * Starting points, not measurements of any product. They are round numbers for the three kinds of
 * robot that turn up at most competitions, and every field can be edited.
 */
export const ROBOT_PRESETS: readonly RobotProfile[] = [
  {
    name: 'Classroom robot', lengthMm: 180, widthMm: 150, wheelGapMm: 130, sensorAheadMm: 70,
    sensorCount: 5, sensorPitchMm: 15, topSpeed: 0.5, acceleration: 1.5, grip: 3,
  },
  {
    name: 'University robot', lengthMm: 200, widthMm: 160, wheelGapMm: 130, sensorAheadMm: 100,
    sensorCount: 8, sensorPitchMm: 10, topSpeed: 1.5, acceleration: 4, grip: 7,
  },
  {
    name: 'Fast racer', lengthMm: 160, widthMm: 120, wheelGapMm: 100, sensorAheadMm: 110,
    sensorCount: 14, sensorPitchMm: 7, topSpeed: 4, acceleration: 12, grip: 16,
  },
];

export const DEFAULT_ROBOT = ROBOT_PRESETS[1];

/** Limits for each field, shared by the form that edits a robot and the parser that reads one. */
export const ROBOT_FIELDS: readonly {
  readonly key: Exclude<keyof RobotProfile, 'name'>;
  readonly label: string;
  readonly unit: 'mm' | 'm/s' | 'm/s²' | '';
  readonly min: number;
  readonly max: number;
  readonly step: number;
}[] = [
  { key: 'lengthMm', label: 'Length', unit: 'mm', min: 40, max: 500, step: 5 },
  { key: 'widthMm', label: 'Width', unit: 'mm', min: 40, max: 500, step: 5 },
  { key: 'wheelGapMm', label: 'Wheel gap', unit: 'mm', min: 30, max: 450, step: 5 },
  { key: 'sensorAheadMm', label: 'Sensor bar ahead', unit: 'mm', min: 0, max: 400, step: 5 },
  { key: 'sensorCount', label: 'Sensors', unit: '', min: 2, max: 32, step: 1 },
  { key: 'sensorPitchMm', label: 'Sensor spacing', unit: 'mm', min: 3, max: 60, step: 0.5 },
  { key: 'topSpeed', label: 'Top speed', unit: 'm/s', min: 0.05, max: 10, step: 0.05 },
  { key: 'acceleration', label: 'Acceleration', unit: 'm/s²', min: 0.1, max: 60, step: 0.1 },
  { key: 'grip', label: 'Sideways grip', unit: 'm/s²', min: 0.5, max: 60, step: 0.5 },
];
