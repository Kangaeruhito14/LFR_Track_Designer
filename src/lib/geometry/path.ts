/**
 * Path — the geometric core.
 *
 * A track centreline is a sequence of segments: straight lines, circular arcs
 * and cubic Béziers. Everything the product claims to know about a track —
 * its length, its sharpest turn, whether a robot can hold the line, where the
 * black ink actually goes — is computed from this, not read off a picture.
 *
 * Pure functions, no DOM, millimetres throughout.
 */

export interface Pt {
  x: number;
  y: number;
}

export type Segment =
  | { kind: 'line'; to: Pt }
  | { kind: 'cubic'; c1: Pt; c2: Pt; to: Pt }
  /** Circular arc, swept about `centre` from the current point. */
  | { kind: 'arc'; centre: Pt; radius: number; startAngle: number; endAngle: number; to: Pt };

export interface Path {
  start: Pt;
  segments: Segment[];
  closed: boolean;
}

// ── construction ───────────────────────────────────────────────────────────

export function pt(x: number, y: number): Pt {
  return { x, y };
}

export function path(start: Pt): Path {
  return { start, segments: [], closed: false };
}

export function lineTo(p: Path, to: Pt): Path {
  return { ...p, segments: [...p.segments, { kind: 'line', to }] };
}

export function cubicTo(p: Path, c1: Pt, c2: Pt, to: Pt): Path {
  return { ...p, segments: [...p.segments, { kind: 'cubic', c1, c2, to }] };
}

/**
 * Append a circular arc of `radius` sweeping `sweep` radians about a centre
 * placed perpendicular to the current heading. Positive sweep turns left.
 */
export function arcTo(p: Path, centre: Pt, radius: number, startAngle: number, endAngle: number): Path {
  const to = pointOnCircle(centre, radius, endAngle);
  return { ...p, segments: [...p.segments, { kind: 'arc', centre, radius, startAngle, endAngle, to }] };
}

export function close(p: Path): Path {
  return { ...p, closed: true };
}

export function endPoint(p: Path): Pt {
  const last = p.segments[p.segments.length - 1];
  return last ? last.to : p.start;
}

export function pointOnCircle(centre: Pt, radius: number, angle: number): Pt {
  return { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) };
}

// ── evaluation ─────────────────────────────────────────────────────────────

export function cubicAt(p0: Pt, c1: Pt, c2: Pt, p1: Pt, t: number): Pt {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * c1.x + c * c2.x + d * p1.x,
    y: a * p0.y + b * c1.y + c * c2.y + d * p1.y,
  };
}

/** First derivative of a cubic — the tangent vector, unnormalised. */
export function cubicTangentAt(p0: Pt, c1: Pt, c2: Pt, p1: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: 3 * u * u * (c1.x - p0.x) + 6 * u * t * (c2.x - c1.x) + 3 * t * t * (p1.x - c2.x),
    y: 3 * u * u * (c1.y - p0.y) + 6 * u * t * (c2.y - c1.y) + 3 * t * t * (p1.y - c2.y),
  };
}

/** Second derivative of a cubic — needed for curvature. */
export function cubicSecondAt(p0: Pt, c1: Pt, c2: Pt, p1: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: 6 * u * (c2.x - 2 * c1.x + p0.x) + 6 * t * (p1.x - 2 * c2.x + c1.x),
    y: 6 * u * (c2.y - 2 * c1.y + p0.y) + 6 * t * (p1.y - 2 * c2.y + c1.y),
  };
}

// ── sampling ───────────────────────────────────────────────────────────────

export interface SampleOptions {
  /** Target spacing between samples, in millimetres. Smaller is more accurate. */
  resolutionMm?: number;
}

/**
 * Flatten a path into points. Curves are subdivided by arc length rather than
 * by a fixed step count, so a 2 m sweep and a 20 mm fillet get proportionate
 * detail instead of the same 32 segments each.
 */
export function samplePath(p: Path, opts: SampleOptions = {}): Pt[] {
  const res = opts.resolutionMm ?? 2;
  const out: Pt[] = [p.start];
  let cursor = p.start;

  for (const seg of p.segments) {
    if (seg.kind === 'line') {
      out.push(seg.to);
    } else if (seg.kind === 'arc') {
      const sweep = Math.abs(seg.endAngle - seg.startAngle);
      const steps = Math.max(2, Math.ceil((sweep * seg.radius) / res));
      for (let i = 1; i <= steps; i++) {
        const a = seg.startAngle + ((seg.endAngle - seg.startAngle) * i) / steps;
        out.push(pointOnCircle(seg.centre, seg.radius, a));
      }
    } else {
      // Chord + control-net length brackets the true arc length closely enough
      // to choose a step count without an expensive first pass.
      const rough =
        dist(cursor, seg.c1) + dist(seg.c1, seg.c2) + dist(seg.c2, seg.to) + dist(cursor, seg.to);
      const steps = Math.max(2, Math.ceil(rough / 2 / res));
      for (let i = 1; i <= steps; i++) {
        out.push(cubicAt(cursor, seg.c1, seg.c2, seg.to, i / steps));
      }
    }
    cursor = seg.to;
  }

  if (p.closed && (cursor.x !== p.start.x || cursor.y !== p.start.y)) out.push(p.start);
  return out;
}

// ── measurement ────────────────────────────────────────────────────────────

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function polylineLength(points: Pt[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  return total;
}

/** Total centreline length in millimetres. */
export function pathLength(p: Path, opts: SampleOptions = {}): number {
  return polylineLength(samplePath(p, { resolutionMm: opts.resolutionMm ?? 0.5 }));
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function bounds(points: Pt[]): Bounds {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const q of points) {
    if (q.x < minX) minX = q.x;
    if (q.y < minY) minY = q.y;
    if (q.x > maxX) maxX = q.x;
    if (q.y > maxY) maxY = q.y;
  }
  return { minX, minY, maxX, maxY };
}

export function boundsSize(b: Bounds): { width: number; height: number } {
  return { width: b.maxX - b.minX, height: b.maxY - b.minY };
}

// ── curvature: the part that makes this a robotics tool ────────────────────

/**
 * Signed curvature at each sample of a polyline, via the circumscribed circle
 * of each consecutive triple. κ = 1/r, so r = 1/|κ|.
 *
 * This is how "minimum radius 150 mm" gets computed, and it is the number a
 * line-follower actually cares about: too tight and the robot leaves the line
 * no matter how good the controller is.
 */
export function curvatureProfile(points: Pt[]): number[] {
  const out: number[] = new Array(points.length).fill(0);
  for (let i = 1; i < points.length - 1; i++) {
    out[i] = curvatureAt(points[i - 1], points[i], points[i + 1]);
  }
  if (points.length > 2) {
    out[0] = out[1];
    out[out.length - 1] = out[out.length - 2];
  }
  return out;
}

/** Signed curvature through three points. Positive turns anticlockwise. */
export function curvatureAt(a: Pt, b: Pt, c: Pt): number {
  const ab = dist(a, b);
  const bc = dist(b, c);
  const ca = dist(c, a);
  if (ab === 0 || bc === 0 || ca === 0) return 0;
  // Twice the signed triangle area.
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return (2 * cross) / (ab * bc * ca);
}

export interface CurvatureSummary {
  /** Tightest radius anywhere on the path, in mm. Infinity for a straight line. */
  minRadiusMm: number;
  /** Where that happens, as an index into the sampled points. */
  minRadiusIndex: number;
  maxCurvature: number;
}

export function summariseCurvature(points: Pt[]): CurvatureSummary {
  const ks = curvatureProfile(points);
  let maxK = 0;
  let idx = 0;
  for (let i = 0; i < ks.length; i++) {
    const k = Math.abs(ks[i]);
    if (k > maxK) {
      maxK = k;
      idx = i;
    }
  }
  return {
    minRadiusMm: maxK === 0 ? Infinity : 1 / maxK,
    minRadiusIndex: idx,
    maxCurvature: maxK,
  };
}

/**
 * Count the corners a competitor would count.
 *
 * The previous implementation counted direction REVERSALS, so a rounded
 * rectangle — four corners, all turning the same way — scored 1. A track's
 * turn count means "how many times does the robot have to corner", which is a
 * different question, and the one answered here: a turn is a sustained heading
 * change of at least `minTurnDeg`, ended either by turning the other way or by
 * a straight run of at least `straightRunMm`.
 */
export function countTurns(points: Pt[], minTurnDeg = 25, straightRunMm = 60): number {
  if (points.length < 3) return 0;
  const threshold = (minTurnDeg * Math.PI) / 180;
  // Below this a vertex is treated as going straight. Chosen under the
  // per-vertex turn of the largest radius we care to resolve, so a gentle
  // sweep still reads as a turn rather than as a straight.
  const TINY = (0.2 * Math.PI) / 180;

  let turns = 0;
  let accumulated = 0;
  let sign = 0;
  let straightDist = 0;

  const flush = () => {
    if (Math.abs(accumulated) >= threshold) turns++;
    accumulated = 0;
    sign = 0;
  };

  for (let i = 1; i < points.length - 1; i++) {
    const h1 = Math.atan2(points[i].y - points[i - 1].y, points[i].x - points[i - 1].x);
    const h2 = Math.atan2(points[i + 1].y - points[i].y, points[i + 1].x - points[i].x);
    let delta = h2 - h1;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;

    if (Math.abs(delta) < TINY) {
      straightDist += dist(points[i], points[i + 1]);
      if (straightDist >= straightRunMm) flush();
      continue;
    }

    straightDist = 0;
    const s = Math.sign(delta);
    if (sign !== 0 && s !== sign) flush();
    sign = s;
    accumulated += delta;
  }
  flush();
  return turns;
}

/**
 * Total turning along a path, in radians — how far the heading rotates in
 * total, regardless of direction.
 *
 * Turn COUNT alone misjudges sustained curvature. A 3.5-revolution spiral is
 * one continuous same-handed turn, so `countTurns` reports 1, and a four-corner
 * oval reports 4 — which made the complexity score rate the oval as twice as
 * demanding as the spiral. Winding tells the other half of the story: the oval
 * turns through 360 degrees, the spiral through roughly 1260.
 */
export function totalTurning(points: Pt[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const h1 = Math.atan2(points[i].y - points[i - 1].y, points[i].x - points[i - 1].x);
    const h2 = Math.atan2(points[i + 1].y - points[i].y, points[i + 1].x - points[i].x);
    let d = h2 - h1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    sum += Math.abs(d);
  }
  return sum;
}

/**
 * The tightest radius on a path, measured at a scale that matches the feature.
 *
 * Three-point curvature is exact for points on a circle but useless on a
 * polyline whose vertices are further apart than the measuring window: a
 * densely resampled polygon is straight along every chord and infinitely sharp
 * at every vertex, so a gentle 300 mm sweep drawn in 5° steps measures as a
 * sequence of hairpins. That is not a hypothetical — it made the editor report
 * a hand-drawn 90 mm corner as 66 mm.
 *
 * So each point is measured at several baselines, and the estimate kept is the
 * one whose baseline is commensurate with the radius it found (d ≈ R/3). A
 * 40 mm hairpin is then measured over ~13 mm and a 300 mm sweep over ~100 mm,
 * which is what makes both come out right.
 */
export function minTurnRadius(
  points: Pt[],
  opts: { closed?: boolean; spacingMm?: number } = {},
): { radiusMm: number; index: number } {
  const spacing = opts.spacingMm ?? 2;
  const pts = resampleUniform(points, spacing);
  const n = pts.length;
  if (n < 5) return { radiusMm: Infinity, index: 0 };

  // You cannot resolve a feature finer than your sampling. A polyline's own
  // vertices are genuine corners of the stored geometry, so any baseline
  // shorter than the spacing between them measures the polygon: at a vertex of
  // a 300 mm arc sampled every 5 degrees, a 6 mm baseline reports 137 mm. The
  // floor is set from the input's own segment length so the window always
  // spans several original vertices.
  const segs: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const d = dist(points[i - 1], points[i]);
    if (d > 0) segs.push(d);
  }
  segs.sort((a, b) => a - b);
  const medianSeg = segs.length ? segs[Math.floor(segs.length / 2)] : spacing;
  const minBaseline = Math.max(6, medianSeg * 3);

  const ALL_SCALES_MM = [6, 9, 12, 18, 24, 36, 48, 72, 96, 144, 192];
  const SCALES_MM = ALL_SCALES_MM.filter((d) => d >= minBaseline);
  if (SCALES_MM.length === 0) SCALES_MM.push(ALL_SCALES_MM[ALL_SCALES_MM.length - 1]);

  let best = Infinity;
  let bestIdx = 0;

  for (let i = 0; i < n; i++) {
    let radiusHere = Infinity;
    let bestScore = Infinity;

    for (const d of SCALES_MM) {
      const k = Math.max(1, Math.round(d / spacing));
      let a: Pt, b: Pt, c: Pt;
      if (opts.closed) {
        a = pts[(i - k + n * 4) % n];
        b = pts[i];
        c = pts[(i + k) % n];
      } else {
        if (i - k < 0 || i + k >= n) continue;
        a = pts[i - k];
        b = pts[i];
        c = pts[i + k];
      }
      const kappa = Math.abs(curvatureAt(a, b, c));
      if (kappa === 0) continue;
      const R = 1 / kappa;
      // Keep the reading taken at a baseline proportional to the feature size.
      const score = Math.abs(Math.log(R / 3 / d));
      if (score < bestScore) {
        bestScore = score;
        radiusHere = R;
      }
    }

    if (radiusHere < best) {
      best = radiusHere;
      bestIdx = i;
    }
  }
  return { radiusMm: best, index: bestIdx };
}

/** Resample a polyline to a uniform spacing, in millimetres. */
export function resampleUniform(points: Pt[], spacingMm: number): Pt[] {
  if (points.length < 2 || spacingMm <= 0) return points.slice();
  const out: Pt[] = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    let segLen = dist(a, b);
    if (segLen === 0) continue;
    let t = 0;
    while (carry + segLen >= spacingMm) {
      const need = (spacingMm - carry) / segLen;
      t += need * (1 - t);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      segLen -= spacingMm - carry;
      carry = 0;
    }
    carry += segLen;
  }
  const last = points[points.length - 1];
  if (dist(out[out.length - 1], last) > 1e-6) out.push(last);
  return out;
}

// ── SVG ────────────────────────────────────────────────────────────────────

/**
 * Emit an SVG path. Arcs become real `A` commands and cubics real `C`
 * commands, so the output stays a true vector rather than a dense polyline —
 * which is what keeps an exported SVG or PDF editable in Illustrator.
 */
export function toPathD(p: Path, decimals = 2): string {
  const n = (v: number) => Number(v.toFixed(decimals));
  let d = `M ${n(p.start.x)} ${n(p.start.y)}`;
  for (const seg of p.segments) {
    if (seg.kind === 'line') {
      d += ` L ${n(seg.to.x)} ${n(seg.to.y)}`;
    } else if (seg.kind === 'cubic') {
      d += ` C ${n(seg.c1.x)} ${n(seg.c1.y)}, ${n(seg.c2.x)} ${n(seg.c2.y)}, ${n(seg.to.x)} ${n(seg.to.y)}`;
    } else {
      const sweep = seg.endAngle - seg.startAngle;
      const largeArc = Math.abs(sweep) > Math.PI ? 1 : 0;
      const sweepFlag = sweep > 0 ? 1 : 0;
      d += ` A ${n(seg.radius)} ${n(seg.radius)} 0 ${largeArc} ${sweepFlag} ${n(seg.to.x)} ${n(seg.to.y)}`;
    }
  }
  if (p.closed) d += ' Z';
  return d;
}

/** Polyline form, for when a consumer cannot handle curves. */
export function polylineToPathD(points: Pt[], decimals = 2): string {
  if (points.length === 0) return '';
  const n = (v: number) => Number(v.toFixed(decimals));
  return (
    `M ${n(points[0].x)} ${n(points[0].y)} ` +
    points
      .slice(1)
      .map((q) => `L ${n(q.x)} ${n(q.y)}`)
      .join(' ')
  );
}

// ── track width ────────────────────────────────────────────────────────────

/**
 * Offset a polyline sideways by `offsetMm`. Offsetting the centreline by
 * ±width/2 gives the two edges of the physical black line, which is what makes
 * track width a document property rather than a stroke setting (§24).
 *
 * This is the naive normal-offset: correct for gentle curves, and it self-
 * intersects where the offset exceeds the local radius. Callers that care
 * should check `summariseCurvature` first — a radius smaller than half the
 * track width is not buildable anyway.
 */
export function offsetPolyline(points: Pt[], offsetMm: number): Pt[] {
  if (points.length < 2) return points.slice();
  const out: Pt[] = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    // Left normal of the tangent.
    out.push({ x: points[i].x - (ty / len) * offsetMm, y: points[i].y + (tx / len) * offsetMm });
  }
  return out;
}

/** Both edges of the physical track ink, from a centreline. */
export function trackEdges(points: Pt[], widthMm: number): { left: Pt[]; right: Pt[] } {
  return {
    left: offsetPolyline(points, widthMm / 2),
    right: offsetPolyline(points, -widthMm / 2),
  };
}

// ── intersections ──────────────────────────────────────────────────────────

/**
 * Where does the path cross itself? A crossing is a legitimate track feature
 * (an X junction) and also a common accident, so the validator needs to know
 * about every one of them (§91).
 *
 * A closed track's first and last segments meet at the closure point. That is
 * a joint, not a crossing — reporting it would flag every closed circuit, i.e.
 * every real LFR track, as self-intersecting. Hits where both segments are at
 * an endpoint are therefore filtered out.
 *
 * `skipAdjacent` only skips the directly neighbouring segment — anything
 * larger silently steps over real crossings (a figure-eight's centre is the
 * segment two along from where it started).
 */
export function selfIntersections(points: Pt[], skipAdjacent = 1): Pt[] {
  const hits: Pt[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    for (let j = i + 1 + skipAdjacent; j < points.length - 1; j++) {
      const hit = segmentIntersectionDetailed(points[i], points[i + 1], points[j], points[j + 1]);
      if (hit && !hit.isJoint) hits.push(hit.point);
    }
  }
  return hits;
}

export interface SegmentHit {
  point: Pt;
  /** Position along the first segment, 0..1. */
  t: number;
  /** Position along the second segment, 0..1. */
  u: number;
  /** True when the segments merely touch end-to-end rather than cross. */
  isJoint: boolean;
}

const ENDPOINT_EPS = 1e-9;

export function segmentIntersectionDetailed(a1: Pt, a2: Pt, b1: Pt, b2: Pt): SegmentHit | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-12) return null; // parallel or degenerate
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom;
  const u = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;

  const atEndOfA = t <= ENDPOINT_EPS || t >= 1 - ENDPOINT_EPS;
  const atEndOfB = u <= ENDPOINT_EPS || u >= 1 - ENDPOINT_EPS;

  return {
    point: { x: a1.x + t * dax, y: a1.y + t * day },
    t,
    u,
    isJoint: atEndOfA && atEndOfB,
  };
}

export function segmentIntersection(a1: Pt, a2: Pt, b1: Pt, b2: Pt): Pt | null {
  return segmentIntersectionDetailed(a1, a2, b1, b2)?.point ?? null;
}
