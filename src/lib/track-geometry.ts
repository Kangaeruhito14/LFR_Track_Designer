/**
 * TrackForge — track geometry kernel.
 *
 * A pure, dependency-free module that composes real line-follower circuits from
 * straights and tangent-continuous arcs. Every number the marketing site shows
 * (path length, minimum radius, crossings, dimensions) is measured from the
 * geometry produced here — nothing is hand-authored path data and nothing is a
 * raster image of a drawing.
 *
 * Keeping this layer free of any rendering or framework concern is deliberate:
 * spec §162 requires the document model, the renderers and the exporters to stay
 * three separate layers. This is the seed of that model layer.
 *
 * Coordinate system: millimetres, x to the right, y downward (SVG-native),
 * origin at the top-left corner of the arena.
 */

export type Pt = { x: number; y: number };

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

/** One corner of the source polygon, and the fillet radius applied to it. */
export interface CornerSpec {
  id: string;
  x: number;
  y: number;
  /** fillet radius in mm */
  r: number;
}

/** A tangent-continuous arc produced by filleting a polygon corner. */
export interface Corner {
  id: string;
  vertex: Pt;
  center: Pt;
  radius: number;
  /** signed heading change through the arc, radians. Positive = clockwise on screen. */
  deflection: number;
  tangentIn: Pt;
  tangentOut: Pt;
  startAngle: number;
  endAngle: number;
  arcLength: number;
}

/** The straight run between two consecutive corners, after both fillets. */
export interface Straight {
  id: string;
  from: Pt;
  to: Pt;
  length: number;
  /** radians, 0 = +x */
  heading: number;
}

export interface Marker {
  label: string;
  point: Pt;
  /** radians, tangent direction of travel at the marker */
  heading: number;
}

export interface Circuit {
  id: string;
  name: string;
  /** the enclosing arena, in mm */
  arena: { width: number; height: number };
  /** width of the painted line, in mm */
  trackWidth: number;
  points: Pt[];
  /** SVG path data for `points`, closed */
  d: string;
  /** measured length of the drawn polyline, in mm */
  length: number;
  minRadius: number;
  corners: Corner[];
  straights: Straight[];
  /** self-intersections between straight runs */
  crossings: Pt[];
  bounds: Bounds;
  mainStraight: Straight;
  markers: { start: Marker; finish: Marker };
}

const EPS = 1e-9;
export const TAU = Math.PI * 2;

/* ── primitives ─────────────────────────────────────────────────────────── */

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function lerp(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function unit(v: Pt): Pt {
  const m = Math.hypot(v.x, v.y);
  return m < EPS ? { x: 0, y: 0 } : { x: v.x / m, y: v.y / m };
}

/**
 * Sample a circular arc. Angles are in radians, measured from +x toward +y.
 * Both endpoints are included, so consecutive arcs join without a gap.
 */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number, steps = 24): Pt[] {
  const n = Math.max(1, Math.floor(steps));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return out;
}

export function toPathD(pts: Pt[], close = false): string {
  if (pts.length === 0) return '';
  const n = close && pts.length > 1 && dist(pts[0]!, pts[pts.length - 1]!) < 1e-6 ? pts.length - 1 : pts.length;
  const round = (v: number) => (Math.round(v * 100) / 100).toString();
  let d = `M ${round(pts[0]!.x)} ${round(pts[0]!.y)}`;
  for (let i = 1; i < n; i++) d += ` L ${round(pts[i]!.x)} ${round(pts[i]!.y)}`;
  return close ? `${d} Z` : d;
}

export function pathLength(pts: Pt[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1]!, pts[i]!);
  return total;
}

export function bounds(pts: Pt[]): Bounds {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/** Walk the polyline and return the point (and travel direction) at distance `s`. */
export function pointAtDistance(pts: Pt[], s: number): Marker {
  const total = pathLength(pts);
  let target = total > 0 ? ((s % total) + total) % total : 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = dist(a, b);
    if (seg < EPS) continue;
    if (target <= seg) {
      return {
        label: '',
        point: lerp(a, b, target / seg),
        heading: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
    target -= seg;
  }
  const last = pts[pts.length - 1] ?? { x: 0, y: 0 };
  return { label: '', point: last, heading: 0 };
}

/** Proper intersection of two segments, or null. Touching endpoints are ignored. */
export function segmentIntersection(a1: Pt, a2: Pt, b1: Pt, b2: Pt): Pt | null {
  const rx = a2.x - a1.x, ry = a2.y - a1.y;
  const sx = b2.x - b1.x, sy = b2.y - b1.y;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < EPS) return null;
  const t = ((b1.x - a1.x) * sy - (b1.y - a1.y) * sx) / denom;
  const u = ((b1.x - a1.x) * ry - (b1.y - a1.y) * rx) / denom;
  if (t <= EPS || t >= 1 - EPS || u <= EPS || u >= 1 - EPS) return null;
  return { x: a1.x + t * rx, y: a1.y + t * ry };
}

/* ── the builder ────────────────────────────────────────────────────────── */

/**
 * Round every corner of a closed polygon with a tangent arc of the requested
 * radius. Closure and G1 (tangent) continuity are guaranteed by construction:
 * each arc is tangent to both adjacent edges, so there is never a kink and the
 * loop always closes on itself.
 *
 * Throws when two adjacent fillets would overlap — an infeasible layout is a
 * bug in the vertex list, not something to silently paper over.
 */
export function filletPolygon(
  specs: CornerSpec[],
  opts: { chord?: number } = {},
): { points: Pt[]; corners: Corner[]; straights: Straight[] } {
  const n = specs.length;
  if (n < 3) throw new Error('filletPolygon() needs at least three vertices');
  const chord = opts.chord ?? 3;

  const corners: Corner[] = specs.map((cur, i) => {
    const prev = specs[(i - 1 + n) % n]!;
    const next = specs[(i + 1) % n]!;
    const vertex: Pt = { x: cur.x, y: cur.y };

    const inDir = unit({ x: vertex.x - prev.x, y: vertex.y - prev.y });
    const outDir = unit({ x: next.x - vertex.x, y: next.y - vertex.y });
    const cross = inDir.x * outDir.y - inDir.y * outDir.x;
    const dot = inDir.x * outDir.x + inDir.y * outDir.y;
    const deflection = Math.atan2(cross, dot);

    if (Math.abs(Math.abs(deflection) - Math.PI) < 1e-6) {
      throw new Error(`Corner "${cur.id}" reverses direction; a 180° vertex cannot be filleted`);
    }

    const tangentLength = Math.abs(deflection) < 1e-9 ? 0 : cur.r * Math.tan(Math.abs(deflection) / 2);
    const tangentIn: Pt = { x: vertex.x - inDir.x * tangentLength, y: vertex.y - inDir.y * tangentLength };
    const tangentOut: Pt = { x: vertex.x + outDir.x * tangentLength, y: vertex.y + outDir.y * tangentLength };

    // Centre sits perpendicular to the incoming direction, on the side we turn to.
    const s = Math.sign(deflection) || 1;
    const normal: Pt = { x: -inDir.y * s, y: inDir.x * s };
    const center: Pt = { x: tangentIn.x + normal.x * cur.r, y: tangentIn.y + normal.y * cur.r };
    const startAngle = Math.atan2(tangentIn.y - center.y, tangentIn.x - center.x);

    return {
      id: cur.id,
      vertex,
      center,
      radius: cur.r,
      deflection,
      tangentIn,
      tangentOut,
      startAngle,
      endAngle: startAngle + deflection,
      arcLength: cur.r * Math.abs(deflection),
    };
  });

  const straights: Straight[] = corners.map((c, i) => {
    const nextCorner = corners[(i + 1) % n]!;
    const from = c.tangentOut;
    const to = nextCorner.tangentIn;
    const edge = unit({ x: nextCorner.vertex.x - c.vertex.x, y: nextCorner.vertex.y - c.vertex.y });
    const signed = (to.x - from.x) * edge.x + (to.y - from.y) * edge.y;
    if (signed < -1e-6) {
      throw new Error(
        `Fillets at "${c.id}" and "${nextCorner.id}" overlap by ${Math.abs(signed).toFixed(1)} mm — reduce a radius or lengthen the edge`,
      );
    }
    return {
      id: `${c.id}->${nextCorner.id}`,
      from,
      to,
      length: Math.max(0, signed),
      heading: signed > EPS ? Math.atan2(to.y - from.y, to.x - from.x) : Math.atan2(edge.y, edge.x),
    };
  });

  const points: Pt[] = [];
  for (const c of corners) {
    const steps = Math.max(2, Math.ceil(c.arcLength / chord));
    points.push(...arc(c.center.x, c.center.y, c.radius, c.startAngle, c.endAngle, steps));
  }
  points.push({ ...points[0]! }); // explicit closure

  return { points, corners, straights };
}

/* ── circuits ───────────────────────────────────────────────────────────── */

interface CircuitConfig {
  id: string;
  name: string;
  arena: { width: number; height: number };
  trackWidth: number;
  vertices: CornerSpec[];
  /** id of the straight that carries the start/finish gate; defaults to the longest run */
  mainStraightId?: string;
  chord?: number;
}

function buildCircuit(cfg: CircuitConfig): Circuit {
  const { points, corners, straights } = filletPolygon(cfg.vertices, { chord: cfg.chord });

  const runs = straights.filter((s) => s.length > 0.5);
  const crossings: Pt[] = [];
  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      const hit = segmentIntersection(runs[i]!.from, runs[i]!.to, runs[j]!.from, runs[j]!.to);
      if (hit) crossings.push(hit);
    }
  }

  const mainStraight =
    (cfg.mainStraightId ? straights.find((s) => s.id === cfg.mainStraightId) : undefined) ??
    straights.reduce((best, s) => (s.length > best.length ? s : best), straights[0]!);

  return {
    id: cfg.id,
    name: cfg.name,
    arena: cfg.arena,
    trackWidth: cfg.trackWidth,
    points,
    d: toPathD(points, true),
    length: pathLength(points),
    minRadius: corners.reduce((m, c) => Math.min(m, c.radius), Infinity),
    corners,
    straights,
    crossings,
    bounds: bounds(points),
    mainStraight,
    markers: {
      start: { label: 'START', point: lerp(mainStraight.from, mainStraight.to, 0.18), heading: mainStraight.heading },
      finish: { label: 'FINISH', point: lerp(mainStraight.from, mainStraight.to, 0.82), heading: mainStraight.heading },
    },
  };
}

/**
 * The hero circuit: a closed line-follower course inside a 1200 x 900 mm arena.
 *
 * Reading the vertex list in driving order gives the course description —
 * start straight, S-curve, 90° sweep, 180° hairpin, inner loop with a crossing,
 * and the return leg back to the gate.
 */
export const COMPETITION_CIRCUIT_VERTICES: CornerSpec[] = [
  { id: 'start-corner', x: 150, y: 790, r: 100 },   // onto the start straight
  { id: 'chicane-a', x: 600, y: 790, r: 200 },      // S-curve, first bend
  { id: 'chicane-b', x: 740, y: 650, r: 200 },      // S-curve, counter bend
  { id: 'sweep-90', x: 1050, y: 650, r: 180 },      // 90° sweep onto the east straight
  { id: 'hairpin-a', x: 1050, y: 170, r: 100 },     // 180° hairpin, entry half
  { id: 'hairpin-b', x: 850, y: 170, r: 100 },      // 180° hairpin, exit half
  { id: 'inner-entry', x: 850, y: 450, r: 140 },    // turn into the interior
  { id: 'loop-a', x: 430, y: 450, r: 100 },         // inner loop
  { id: 'loop-b', x: 430, y: 240, r: 100 },
  { id: 'loop-c', x: 700, y: 240, r: 100 },
  { id: 'loop-d', x: 700, y: 580, r: 100 },         // crosses the inner-entry run
  { id: 'return-corner', x: 150, y: 580, r: 100 },  // return leg down to the gate
];

export function buildCompetitionCircuit(): Circuit {
  return buildCircuit({
    id: 'competition-circuit',
    name: 'Competition Circuit',
    arena: { width: 1200, height: 900 },
    trackWidth: 20,
    vertices: COMPETITION_CIRCUIT_VERTICES,
    mainStraightId: 'start-corner->chicane-a',
  });
}

export function buildSprintOval(): Circuit {
  return buildCircuit({
    id: 'sprint-oval',
    name: 'Sprint Oval',
    arena: { width: 1200, height: 900 },
    trackWidth: 20,
    vertices: [
      { id: 'sw', x: 300, y: 650, r: 195 },
      { id: 'nw', x: 300, y: 250, r: 195 },
      { id: 'ne', x: 900, y: 250, r: 195 },
      { id: 'se', x: 900, y: 650, r: 195 },
    ],
    mainStraightId: 'se->sw',
  });
}

export function buildZigZagSprint(): Circuit {
  return buildCircuit({
    id: 'zig-zag-sprint',
    name: 'Zig-Zag Sprint',
    arena: { width: 1200, height: 900 },
    trackWidth: 20,
    vertices: [
      { id: 'gate', x: 220, y: 700, r: 90 },
      { id: 'east-in', x: 980, y: 700, r: 90 },
      { id: 'step-a', x: 980, y: 470, r: 90 },
      { id: 'step-b', x: 680, y: 470, r: 90 },
      { id: 'step-c', x: 680, y: 240, r: 90 },
      { id: 'step-d', x: 220, y: 240, r: 90 },
    ],
    mainStraightId: 'gate->east-in',
  });
}

export function buildFigureEight(): Circuit {
  return buildCircuit({
    id: 'figure-eight',
    name: 'Figure Eight',
    arena: { width: 1200, height: 900 },
    trackWidth: 20,
    vertices: [
      { id: 'nw', x: 350, y: 250, r: 75 },
      { id: 'ne', x: 850, y: 250, r: 75 },
      { id: 'sw', x: 350, y: 650, r: 75 },
      { id: 'se', x: 850, y: 650, r: 75 },
    ],
    mainStraightId: 'nw->ne',
  });
}

/* ── memoised instances ─────────────────────────────────────────────────── */

function memo<T>(factory: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= factory());
}

export const competitionCircuit = memo(buildCompetitionCircuit);
export const sprintOval = memo(buildSprintOval);
export const zigZagSprint = memo(buildZigZagSprint);
export const figureEight = memo(buildFigureEight);

/* ── formatting ─────────────────────────────────────────────────────────── */

/** 3420 -> "3,420" */
export function formatMm(mm: number): string {
  return Math.round(mm).toLocaleString('en-US');
}

/** 3420 -> "3.42 m" */
export function formatMeters(mm: number): string {
  return `${(mm / 1000).toFixed(2)} m`;
}

export function degrees(radians: number): number {
  return (radians * 180) / Math.PI;
}
