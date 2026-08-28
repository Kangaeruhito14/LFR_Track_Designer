/**
 * Generators — parametric track components.
 *
 * The point of this file: a spiral is not a frozen blob of path data, it is
 * `{ turns: 4.5, innerRadiusMm: 150, spacingMm: 120 }` plus a function. Store
 * the parameters, regenerate the geometry, and the component stays editable
 * forever — which is exactly what §28 asks for and what the current empty
 * templates fail to do (§167).
 *
 * Every generator takes millimetres and radians and returns a `Path`.
 */

import {
  type Path,
  type Pt,
  arcTo,
  close,
  cubicTo,
  endPoint,
  lineTo,
  path,
  pointOnCircle,
  pt,
} from './path';

export const DEG = Math.PI / 180;

// ── straight ───────────────────────────────────────────────────────────────

export interface StraightParams {
  lengthMm: number;
  /** Heading in radians. 0 points along +x. */
  headingRad?: number;
}

export function straight(from: Pt, p: StraightParams): Path {
  const h = p.headingRad ?? 0;
  return lineTo(path(from), {
    x: from.x + Math.cos(h) * p.lengthMm,
    y: from.y + Math.sin(h) * p.lengthMm,
  });
}

// ── arc / corner ───────────────────────────────────────────────────────────

export interface ArcParams {
  radiusMm: number;
  /** How far to turn. Positive turns left (anticlockwise). */
  sweepRad: number;
  headingRad?: number;
}

/**
 * An arc that starts at `from` travelling along `headingRad` and curves by
 * `sweepRad`. The centre is placed perpendicular to the heading, so the arc is
 * always tangent-continuous with whatever preceded it — the property that
 * stops a track having invisible kinks a robot cannot follow.
 */
export function arcCorner(from: Pt, p: ArcParams): Path {
  const h = p.headingRad ?? 0;
  const left = p.sweepRad >= 0;
  const normal = h + (left ? Math.PI / 2 : -Math.PI / 2);
  const centre = { x: from.x + Math.cos(normal) * p.radiusMm, y: from.y + Math.sin(normal) * p.radiusMm };
  const startAngle = Math.atan2(from.y - centre.y, from.x - centre.x);
  const endAngle = startAngle + p.sweepRad;
  return arcTo(path(from), centre, p.radiusMm, startAngle, endAngle);
}

/** Heading after travelling an arc. */
export function headingAfterArc(headingRad: number, sweepRad: number): number {
  return headingRad + sweepRad;
}

// ── U-turn and hairpin ─────────────────────────────────────────────────────

export interface UTurnParams {
  radiusMm: number;
  headingRad?: number;
  /** true turns left. */
  left?: boolean;
}

/** A clean 180°. The classic end-of-straight reversal. */
export function uTurn(from: Pt, p: UTurnParams): Path {
  const left = p.left ?? true;
  return arcCorner(from, {
    radiusMm: p.radiusMm,
    sweepRad: left ? Math.PI : -Math.PI,
    headingRad: p.headingRad ?? 0,
  });
}

export interface HairpinParams extends UTurnParams {
  /** Straight run into and out of the turn. */
  approachMm?: number;
}

/**
 * A hairpin: approach, tight 180, return. Tighter than a U-turn by convention,
 * and the most common place a line-follower loses the line — which is why the
 * validator flags small radii here first.
 */
export function hairpin(from: Pt, p: HairpinParams): Path {
  const h = p.headingRad ?? 0;
  const approach = p.approachMm ?? 0;
  const left = p.left ?? true;
  let out = path(from);
  let cursor = from;

  if (approach > 0) {
    cursor = { x: cursor.x + Math.cos(h) * approach, y: cursor.y + Math.sin(h) * approach };
    out = lineTo(out, cursor);
  }

  const turn = arcCorner(cursor, { radiusMm: p.radiusMm, sweepRad: left ? Math.PI : -Math.PI, headingRad: h });
  out = { ...out, segments: [...out.segments, ...turn.segments] };
  cursor = endPoint(turn);

  if (approach > 0) {
    const back = h + Math.PI;
    out = lineTo(out, { x: cursor.x + Math.cos(back) * approach, y: cursor.y + Math.sin(back) * approach });
  }
  return out;
}

// ── S-curve ────────────────────────────────────────────────────────────────

export interface SCurveParams {
  /** Distance travelled along the heading. */
  lengthMm: number;
  /** Sideways displacement. */
  offsetMm: number;
  headingRad?: number;
  /** How hard the transition is, 0..1. Lower is gentler. */
  tension?: number;
}

/**
 * A cubic S — offset sideways while continuing forward, arriving parallel to
 * the departure heading. Built from one cubic so the curvature is continuous
 * rather than two arcs meeting at a discontinuity.
 */
export function sCurve(from: Pt, p: SCurveParams): Path {
  const h = p.headingRad ?? 0;
  const t = p.tension ?? 0.5;
  const fx = Math.cos(h);
  const fy = Math.sin(h);
  const nx = -Math.sin(h);
  const ny = Math.cos(h);

  const to = {
    x: from.x + fx * p.lengthMm + nx * p.offsetMm,
    y: from.y + fy * p.lengthMm + ny * p.offsetMm,
  };
  const reach = p.lengthMm * t;
  const c1 = { x: from.x + fx * reach, y: from.y + fy * reach };
  const c2 = { x: to.x - fx * reach, y: to.y - fy * reach };
  return cubicTo(path(from), c1, c2, to);
}

// ── serpentine / zigzag ────────────────────────────────────────────────────

export interface SerpentineParams {
  bends: number;
  /** Forward distance per bend. */
  pitchMm: number;
  amplitudeMm: number;
  headingRad?: number;
  tension?: number;
}

/** A run of alternating S-curves — the "dense zigzag" difficulty section. */
export function serpentine(from: Pt, p: SerpentineParams): Path {
  const h = p.headingRad ?? 0;
  let out = path(from);
  let cursor = from;

  for (let i = 0; i < p.bends; i++) {
    const offset = i % 2 === 0 ? p.amplitudeMm : -p.amplitudeMm;
    const leg = sCurve(cursor, {
      lengthMm: p.pitchMm,
      offsetMm: offset,
      headingRad: h,
      tension: p.tension ?? 0.55,
    });
    out = { ...out, segments: [...out.segments, ...leg.segments] };
    cursor = endPoint(leg);
  }
  return out;
}

// ── spiral ─────────────────────────────────────────────────────────────────

export interface SpiralParams {
  turns: number;
  innerRadiusMm: number;
  /** Radial gain per full turn. */
  spacingMm: number;
  /** true winds anticlockwise. */
  anticlockwise?: boolean;
  startAngleRad?: number;
  /** Samples per turn. Higher is smoother. */
  resolution?: number;
}

/**
 * An Archimedean spiral, emitted as line segments.
 *
 * Kept parametric on purpose: this is the component the previous build shipped
 * as a static AI image with mislabelled radii. Here the radius at any point is
 * `innerRadius + spacing * (angle / 2π)` and the drawing cannot disagree with
 * its own callouts.
 */
export function spiral(centre: Pt, p: SpiralParams): Path {
  const dir = p.anticlockwise ? 1 : -1;
  const a0 = p.startAngleRad ?? 0;
  const perTurn = p.resolution ?? 96;
  const steps = Math.max(8, Math.round(perTurn * p.turns));

  const radiusAt = (turnFraction: number) => p.innerRadiusMm + p.spacingMm * turnFraction;

  let out = path(pointOnCircle(centre, radiusAt(0), a0));
  for (let i = 1; i <= steps; i++) {
    const frac = (i / steps) * p.turns;
    const angle = a0 + dir * frac * 2 * Math.PI;
    out = lineTo(out, pointOnCircle(centre, radiusAt(frac), angle));
  }
  return out;
}

/** The radius a spiral reaches at a given turn — used for honest callouts. */
export function spiralRadiusAtTurn(p: SpiralParams, turn: number): number {
  return p.innerRadiusMm + p.spacingMm * turn;
}

export function spiralOuterRadius(p: SpiralParams): number {
  return spiralRadiusAtTurn(p, p.turns);
}

// ── loop ───────────────────────────────────────────────────────────────────

export interface LoopParams {
  radiusMm: number;
  startAngleRad?: number;
  anticlockwise?: boolean;
}

/** A full closed circle. */
export function loop(centre: Pt, p: LoopParams): Path {
  const a0 = p.startAngleRad ?? Math.PI / 2;
  const dir = p.anticlockwise ?? true ? 1 : -1;
  const start = pointOnCircle(centre, p.radiusMm, a0);
  let out = path(start);
  // Two half-arcs: a single 360° arc is degenerate in SVG's A command.
  out = arcTo(out, centre, p.radiusMm, a0, a0 + dir * Math.PI);
  out = arcTo(out, centre, p.radiusMm, a0 + dir * Math.PI, a0 + dir * 2 * Math.PI);
  return close(out);
}

// ── junctions ──────────────────────────────────────────────────────────────

export type JunctionKind = 'T' | 'Y' | 'X';

export interface JunctionParams {
  kind: JunctionKind;
  /** Length of each leg from the centre. */
  legMm: number;
  /** Branch angle from the main line. Ignored for T and X. */
  branchAngleRad?: number;
  headingRad?: number;
}

/**
 * A junction is several paths meeting at a point, so it returns an array —
 * the document keeps them grouped and the validator treats the meeting point
 * as an intentional crossing rather than an accidental overlap.
 */
export function junction(centre: Pt, p: JunctionParams): Path[] {
  const h = p.headingRad ?? 0;
  const leg = (angle: number) =>
    lineTo(path(centre), { x: centre.x + Math.cos(angle) * p.legMm, y: centre.y + Math.sin(angle) * p.legMm });

  if (p.kind === 'X') {
    return [
      lineTo(
        path({ x: centre.x - Math.cos(h) * p.legMm, y: centre.y - Math.sin(h) * p.legMm }),
        { x: centre.x + Math.cos(h) * p.legMm, y: centre.y + Math.sin(h) * p.legMm },
      ),
      lineTo(
        path({
          x: centre.x - Math.cos(h + Math.PI / 2) * p.legMm,
          y: centre.y - Math.sin(h + Math.PI / 2) * p.legMm,
        }),
        {
          x: centre.x + Math.cos(h + Math.PI / 2) * p.legMm,
          y: centre.y + Math.sin(h + Math.PI / 2) * p.legMm,
        },
      ),
    ];
  }

  if (p.kind === 'T') {
    return [
      lineTo(
        path({ x: centre.x - Math.cos(h) * p.legMm, y: centre.y - Math.sin(h) * p.legMm }),
        { x: centre.x + Math.cos(h) * p.legMm, y: centre.y + Math.sin(h) * p.legMm },
      ),
      leg(h + Math.PI / 2),
    ];
  }

  // Y — a stem plus two symmetric branches.
  const branch = p.branchAngleRad ?? 35 * DEG;
  return [
    lineTo(path({ x: centre.x - Math.cos(h) * p.legMm, y: centre.y - Math.sin(h) * p.legMm }), centre),
    leg(h + branch),
    leg(h - branch),
  ];
}

// ── gap ────────────────────────────────────────────────────────────────────

export interface GapParams {
  lengthMm: number;
  gapMm: number;
  headingRad?: number;
}

/**
 * A broken-line section: ink, nothing, ink. Returned as two paths because the
 * absence is the feature — a robot has to cross it blind.
 */
export function gap(from: Pt, p: GapParams): Path[] {
  const h = p.headingRad ?? 0;
  const run = (p.lengthMm - p.gapMm) / 2;
  const step = (start: Pt, d: number): Pt => ({
    x: start.x + Math.cos(h) * d,
    y: start.y + Math.sin(h) * d,
  });
  const a = step(from, run);
  const b = step(a, p.gapMm);
  return [lineTo(path(from), a), lineTo(path(b), step(b, run))];
}

// ── composition ────────────────────────────────────────────────────────────

/** Join paths end to end into one continuous path. */
export function concat(...paths: Path[]): Path {
  if (paths.length === 0) throw new Error('concat needs at least one path');
  const [first, ...rest] = paths;
  let out: Path = { start: first.start, segments: [...first.segments], closed: false };
  for (const p of rest) {
    // If there is a jump between the previous end and this start, bridge it so
    // the result stays a single connected centreline.
    const from = endPoint(out);
    if (Math.hypot(p.start.x - from.x, p.start.y - from.y) > 1e-6) {
      out = lineTo(out, p.start);
    }
    out = { ...out, segments: [...out.segments, ...p.segments] };
  }
  return out;
}

export { pt };
