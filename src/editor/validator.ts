/**
 * Track Validator — reads the semantic track model and reports what is true.
 *
 * Rewritten 2026-08-28 after a live session found it declaring a broken design
 * healthy. A circuit drawn by hand with the pen tool, with no start marker and
 * no finish marker, produced:
 *
 *     COMPLEXITY SCORE 0/100 · Objects 1 · Segments 0 · ✗ Start · ✗ Finish
 *     ✓ No issues found — track looks good!
 *
 * Three faults combined. Only objects stamped with `data.type` by the prefab
 * components panel were counted, so hand-drawn geometry was invisible. The
 * NO_START and NO_FINISH warnings were both gated on `trackSegments > 0`, so
 * invisible geometry silenced them. And EMPTY_CANVAS only fired at zero
 * objects, so one untagged path suppressed that too. The result told the user
 * their track was fine when it could not be run.
 *
 * It now measures the drawing itself through `track-model`, which does not care
 * whether a shape came from the pen, an import or the components panel.
 *
 * Statistics follow §129; the score follows §130, which requires the model be
 * transparent and explicitly NOT presented as universal competition
 * difficulty — hence `scoreBreakdown` and the "Design Complexity" naming.
 */
import { extractTrackModel, type TrackModel } from './track-model';
import { formatLength } from '../lib/geometry';

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  info: ValidationIssue[];
  stats: TrackStats;
  score: number;
  band: ComplexityBand;
  scoreBreakdown: ScoreFactor[];
  model: TrackModel;
}

export interface ValidationIssue {
  type: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  objectIndex?: number;
}

export type ComplexityBand = 'Beginner' | 'Intermediate' | 'Advanced' | 'Extreme';

export interface ScoreFactor {
  label: string;
  detail: string;
  points: number;
}

/** The project-level statistics §129 asks for. */
export interface TrackStats {
  totalObjects: number;
  trackSegments: number;
  junctions: number;
  checkpoints: number;
  hasStart: boolean;
  hasFinish: boolean;
  markers: number;
  gaps: number;
  obstacles: number;
  bridges: number;
  /** Millimetres of centreline. */
  estimatedLength: number;
  lengthLabel: string;
  turns: number;
  /** Total heading change, in degrees. */
  turningDeg: number;
  /** Millimetres; Infinity when the track is entirely straight. */
  minRadius: number;
  minRadiusLabel: string;
  crossings: number;
  closedCircuit: boolean;
  /** Bounding size of everything drawn, in millimetres. */
  extentMm: { width: number; height: number };
}

export interface ValidateConfig {
  canvasWidth: number;
  canvasHeight: number;
  trackWidth?: number;
  /**
   * Design guideline, in millimetres — not a competition rule. Below this a
   * typical differential-drive follower starts cutting the corner. §131 uses
   * 140 mm as its worked example; 100 mm is a permissive default.
   */
  minRadius?: number;
}

const DEFAULT_MIN_RADIUS_MM = 100;

export function validateTrack(canvasJSON: any, config: ValidateConfig): ValidationResult {
  const trackWidth = config.trackWidth ?? 20;
  const minRadiusLimit = config.minRadius ?? DEFAULT_MIN_RADIUS_MM;

  const model = extractTrackModel(canvasJSON, {
    arenaWidthMm: config.canvasWidth,
    arenaHeightMm: config.canvasHeight,
    trackWidthMm: trackWidth,
  });

  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const info: ValidationIssue[] = [];

  // ── Is there a track at all? ─────────────────────────────────────────────
  if (model.elements.length === 0) {
    errors.push({
      type: 'error',
      code: 'EMPTY_CANVAS',
      message: 'Canvas is empty — draw a line or add a track component to begin.',
    });
  } else if (model.centrelines.length === 0) {
    errors.push({
      type: 'error',
      code: 'NO_TRACK_GEOMETRY',
      message:
        `${model.elements.length} object${model.elements.length === 1 ? '' : 's'} on the canvas, ` +
        'but none of them is a line the robot could follow.',
    });
  }

  const hasTrack = model.centrelines.length > 0;

  // ── Competition requirements ─────────────────────────────────────────────
  // Gated on real geometry, so hand-drawn tracks are held to the same bar as
  // prefab ones. This is the gate that used to be wrong.
  if (hasTrack && !model.hasStart) {
    errors.push({
      type: 'error',
      code: 'NO_START',
      message: 'No start marker — a track cannot be run without one.',
    });
  }
  if (hasTrack && !model.hasFinish) {
    errors.push({
      type: 'error',
      code: 'NO_FINISH',
      message: 'No finish marker — a track cannot be scored without one.',
    });
  }

  // ── Geometry the robot has to survive ────────────────────────────────────
  for (const c of model.centrelines) {
    if (Number.isFinite(c.minRadiusMm) && c.minRadiusMm < minRadiusLimit) {
      warnings.push({
        type: 'warning',
        code: 'TIGHT_RADIUS',
        message:
          `"${c.name}" turns at ${formatLength(c.minRadiusMm, 'mm', 0)} radius, ` +
          `tighter than the ${formatLength(minRadiusLimit, 'mm', 0)} guideline. ` +
          'Most followers will cut this corner.',
        objectIndex: c.index,
      });
    }

    if (c.bounds) {
      const b = c.bounds;
      const out =
        b.minX < 0 || b.minY < 0 || b.maxX > model.arena.widthMm || b.maxY > model.arena.heightMm;
      if (out) {
        errors.push({
          type: 'error',
          code: 'OUT_OF_BOUNDS',
          message: `"${c.name}" leaves the ${formatLength(model.arena.widthMm, 'mm', 0)} × ${formatLength(model.arena.heightMm, 'mm', 0)} arena.`,
          objectIndex: c.index,
        });
      }
    }
  }

  // A track narrower than the line it is drawn with cannot be followed.
  if (hasTrack && trackWidth <= 0) {
    errors.push({
      type: 'error',
      code: 'INVALID_WIDTH',
      message: 'Track width must be greater than zero.',
    });
  }

  // ── Crossings need to be declared ────────────────────────────────────────
  // A self-crossing is legal, but only if the designer said what happens there:
  // a junction the robot must decide at, or a bridge that separates the levels.
  const undeclared = model.crossings.length - model.junctions - model.bridges;
  if (undeclared > 0) {
    warnings.push({
      type: 'warning',
      code: 'UNDECLARED_CROSSING',
      message:
        `${undeclared} place${undeclared === 1 ? '' : 's'} where the track crosses itself with no ` +
        'junction or bridge. The robot has no way to know which way to go.',
    });
  }

  // ── Circuit shape ────────────────────────────────────────────────────────
  if (hasTrack && !model.closedCircuit) {
    info.push({
      type: 'info',
      code: 'OPEN_CIRCUIT',
      message: 'Track is open — it starts and ends in different places. Fine for a sprint, not for laps.',
    });
  }

  if (hasTrack && model.totalLengthMm < 500) {
    warnings.push({
      type: 'warning',
      code: 'VERY_SHORT',
      message: `Total path is only ${formatLength(model.totalLengthMm, 'mm', 0)} — shorter than most robots' stopping distance.`,
    });
  }

  const { score, band, breakdown } = complexityScore(model, minRadiusLimit);

  const extent = extentOf(model);

  const stats: TrackStats = {
    totalObjects: model.elements.length,
    trackSegments: model.centrelines.length,
    junctions: model.junctions,
    checkpoints: model.checkpoints,
    hasStart: model.hasStart,
    hasFinish: model.hasFinish,
    markers: model.markers,
    gaps: model.gaps,
    obstacles: model.obstacles,
    bridges: model.bridges,
    estimatedLength: model.totalLengthMm,
    // formatLength takes millimetres and converts, so the value is passed
    // through unscaled — only the unit changes.
    lengthLabel: model.totalLengthMm >= 1000
      ? formatLength(model.totalLengthMm, 'm', 2)
      : formatLength(model.totalLengthMm, 'mm', 0),
    turns: model.turns,
    turningDeg: Math.round(model.turningDeg),
    minRadius: model.minRadiusMm,
    minRadiusLabel: Number.isFinite(model.minRadiusMm)
      ? formatLength(model.minRadiusMm, 'mm', 0)
      : '— (straight)',
    crossings: model.crossings.length,
    closedCircuit: model.closedCircuit,
    extentMm: extent,
  };

  return { isValid: errors.length === 0, errors, warnings, info, stats, score, band, scoreBreakdown: breakdown, model };
}

function extentOf(model: TrackModel): { width: number; height: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const e of model.elements) {
    if (!e.bounds) continue;
    minX = Math.min(minX, e.bounds.minX);
    minY = Math.min(minY, e.bounds.minY);
    maxX = Math.max(maxX, e.bounds.maxX);
    maxY = Math.max(maxY, e.bounds.maxY);
  }
  if (!Number.isFinite(minX)) return { width: 0, height: 0 };
  return { width: Math.round(maxX - minX), height: Math.round(maxY - minY) };
}

/**
 * Design Complexity Score (§130).
 *
 * Every point is attributable to a named factor, and the breakdown is shown to
 * the user. It measures how demanding this design is to follow — deliberately
 * NOT "how hard is this competition", which depends on the robot, the surface
 * and the rules, none of which we know.
 */
export function complexityScore(
  model: TrackModel,
  minRadiusLimit: number,
): { score: number; band: ComplexityBand; breakdown: ScoreFactor[] } {
  const breakdown: ScoreFactor[] = [];
  const add = (label: string, detail: string, points: number) => {
    if (points > 0) breakdown.push({ label, detail, points });
  };

  // Length: a long track is more to get wrong, with diminishing returns.
  const metres = model.totalLengthMm / 1000;
  const lengthPts = Math.min(Math.round(metres * 3), 18);
  add('Path length', `${metres.toFixed(2)} m of line`, lengthPts);

  const turnPts = Math.min(model.turns * 2, 20);
  add('Turns', `${model.turns} direction change${model.turns === 1 ? '' : 's'}`, turnPts);

  // Turn count alone misjudges sustained curvature: a 3.5-revolution spiral is
  // one continuous same-handed turn, so it counted as 1 and scored below a
  // four-corner oval despite being far harder to follow. Winding past the first
  // full revolution is scored separately.
  const revolutions = model.turningDeg / 360;
  const windingPts = Math.min(Math.round(Math.max(0, revolutions - 1) * 6), 16);
  add(
    'Sustained curvature',
    `${revolutions.toFixed(1)} full revolutions of turning`,
    windingPts,
  );

  // Tight radius is the single most demanding property for a follower.
  let radiusPts = 0;
  if (Number.isFinite(model.minRadiusMm) && model.minRadiusMm > 0) {
    const ratio = minRadiusLimit / model.minRadiusMm;
    radiusPts = Math.min(Math.round(Math.max(0, ratio - 1) * 18), 22);
    if (radiusPts > 0) {
      add('Tight corners', `sharpest radius ${Math.round(model.minRadiusMm)} mm`, radiusPts);
    }
  }

  const junctionPts = Math.min(model.junctions * 8, 16);
  add('Junctions', `${model.junctions} decision point${model.junctions === 1 ? '' : 's'}`, junctionPts);

  const crossingPts = Math.min(model.crossings.length * 5, 10);
  add('Crossings', `${model.crossings.length} self-intersection${model.crossings.length === 1 ? '' : 's'}`, crossingPts);

  const gapPts = Math.min(model.gaps * 6, 12);
  add('Gaps', `${model.gaps} break${model.gaps === 1 ? '' : 's'} in the line`, gapPts);

  const obstaclePts = Math.min(model.obstacles * 3, 9);
  add('Obstacles', `${model.obstacles} object${model.obstacles === 1 ? '' : 's'} to avoid`, obstaclePts);

  const checkpointPts = Math.min(model.checkpoints * 2, 6);
  add('Checkpoints', `${model.checkpoints}`, checkpointPts);

  const score = Math.min(
    breakdown.reduce((s, f) => s + f.points, 0),
    100,
  );

  const band: ComplexityBand =
    score >= 75 ? 'Extreme' : score >= 50 ? 'Advanced' : score >= 25 ? 'Intermediate' : 'Beginner';

  return { score, band, breakdown };
}
