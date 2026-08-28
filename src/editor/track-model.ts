/**
 * track-model — reads a canvas and understands it as a TRACK.
 *
 * This is the document-model layer the spec asks for in §162: one semantic
 * description of the design, derived from the drawing but independent of it,
 * which the validator, the exporters and the renderers all read. Nothing in
 * here touches the DOM or Fabric — it takes the serialised JSON and returns
 * geometry in millimetres.
 *
 * It exists because of a concrete failure. The previous validator only counted
 * objects carrying `data.type`, the tag that prefab components stamp on
 * themselves. A track drawn by hand with the pen tool carries no such tag, so
 * it counted zero segments — and since the "no start marker" and "no finish
 * marker" warnings were both gated on `trackSegments > 0`, a hand-drawn circuit
 * with neither start nor finish reported "✓ No issues found — track looks
 * good!". That is the simulated success §4 and §148 forbid, and it is exactly
 * the §180 gap: the editor did not know what a track was.
 *
 * The model does not care how a shape was made. A pen stroke, an imported
 * path and a prefab arc are all centrelines, and are all measured the same way.
 *
 * Units: the project is millimetre-native (§37/§38). One canvas unit is one
 * millimetre of real track, which is why `canvasWidth` defaults to 6000 for a
 * 6 m arena and `trackWidth` to 20 for a 20 mm line.
 */
import {
  bounds,
  countTurns,
  cubicAt,
  dist,
  minTurnRadius,
  polylineLength,
  resampleUniform,
  selfIntersections,
  totalTurning,
  type Bounds,
  type Pt,
} from '../lib/geometry';

// ── What the model recognises ──────────────────────────────────────────────

/**
 * How an element participates in the track.
 *
 * `centreline` is the load-bearing one: it is the line the robot follows, and
 * it is what length, radius, turn and crossing analysis run on.
 */
export type ElementKind =
  | 'centreline'
  | 'marker'
  | 'junction'
  | 'checkpoint'
  | 'gap'
  | 'bridge'
  | 'obstacle'
  | 'annotation';

export interface TrackElement {
  index: number;
  name: string;
  kind: ElementKind;
  /** The prefab's `data.type`, when it came from the components panel. */
  role: string | null;
  markerType: string | null;
  /** Absolute millimetres, flattened to a polyline. Empty for non-geometric elements. */
  points: Pt[];
  closed: boolean;
  lengthMm: number;
  /** Infinity for a straight run. */
  minRadiusMm: number;
  turns: number;
  /** Total heading change along this element, in degrees. */
  turningDeg: number;
  bounds: Bounds | null;
}

export interface TrackModel {
  arena: { widthMm: number; heightMm: number };
  trackWidthMm: number;
  elements: TrackElement[];
  centrelines: TrackElement[];
  /** Sum of every centreline, in millimetres. */
  totalLengthMm: number;
  minRadiusMm: number;
  turns: number;
  /** Total heading change across every centreline, in degrees. Distinguishes
   *  a spiral from an oval, which turn counts alone cannot. */
  turningDeg: number;
  /** Points where the track crosses itself — each needs a junction or a bridge. */
  crossings: Pt[];
  hasStart: boolean;
  hasFinish: boolean;
  /** True when every centreline forms a closed loop. */
  closedCircuit: boolean;
  junctions: number;
  checkpoints: number;
  gaps: number;
  markers: number;
  bridges: number;
  obstacles: number;
}

/** Endpoints closer than this are treated as joined, in millimetres. */
export const JOIN_TOLERANCE_MM = 12;

/** Freehand input is resampled to this spacing before curvature is measured. */
const RESAMPLE_MM = 4;

/** Curve flattening resolution. */
const CURVE_STEPS = 16;

// ── Fabric JSON → millimetres ──────────────────────────────────────────────

type AnyObj = Record<string, any>;

function quadAt(p0: Pt, c: Pt, p1: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y,
  };
}

/**
 * Flatten a Fabric path command list into local-space points.
 *
 * Fabric stores path data in the coordinate space the path was authored in;
 * `left`/`top` place the object afterwards. We flatten first and map second,
 * so curves become polylines before any transform is applied.
 */
function flattenPathCommands(cmds: any[]): { pts: Pt[]; closed: boolean } {
  const pts: Pt[] = [];
  let cur: Pt = { x: 0, y: 0 };
  let closed = false;

  for (const cmd of cmds) {
    if (!Array.isArray(cmd) || cmd.length === 0) continue;
    const op = String(cmd[0]).toUpperCase();
    if (op === 'M') {
      cur = { x: cmd[1], y: cmd[2] };
      pts.push(cur);
    } else if (op === 'L') {
      cur = { x: cmd[1], y: cmd[2] };
      pts.push(cur);
    } else if (op === 'Q') {
      const c = { x: cmd[1], y: cmd[2] };
      const to = { x: cmd[3], y: cmd[4] };
      for (let i = 1; i <= CURVE_STEPS; i++) pts.push(quadAt(cur, c, to, i / CURVE_STEPS));
      cur = to;
    } else if (op === 'C') {
      const c1 = { x: cmd[1], y: cmd[2] };
      const c2 = { x: cmd[3], y: cmd[4] };
      const to = { x: cmd[5], y: cmd[6] };
      for (let i = 1; i <= CURVE_STEPS; i++) pts.push(cubicAt(cur, c1, c2, to, i / CURVE_STEPS));
      cur = to;
    } else if (op === 'Z') {
      closed = true;
    }
  }
  return { pts, closed };
}

/**
 * Map local points into absolute canvas millimetres.
 *
 * Fabric's default origin is the bounding box's top-left, so the local bbox
 * minimum maps to (left, top). Scale is applied about that corner, then the
 * object's rotation about its centre.
 */
function toAbsolute(local: Pt[], obj: AnyObj): Pt[] {
  if (local.length === 0) return [];
  const sx = obj.scaleX ?? 1;
  const sy = obj.scaleY ?? 1;
  const left = obj.left ?? 0;
  const top = obj.top ?? 0;

  let minX = Infinity;
  let minY = Infinity;
  for (const p of local) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
  }

  const mapped = local.map((p) => ({
    x: left + (p.x - minX) * sx,
    y: top + (p.y - minY) * sy,
  }));

  const angle = obj.angle ?? 0;
  if (!angle) return mapped;

  // Rotate about the object's centre, matching how Fabric renders it.
  const b = bounds(mapped);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return mapped.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  });
}

/** Pull a polyline out of any Fabric object that has one. */
function geometryOf(obj: AnyObj): { points: Pt[]; closed: boolean } | null {
  const type = String(obj.type || '').toLowerCase();

  if (type === 'path' && Array.isArray(obj.path)) {
    const { pts, closed } = flattenPathCommands(obj.path);
    return { points: toAbsolute(pts, obj), closed };
  }

  if (type === 'line') {
    const x1 = obj.x1 ?? 0;
    const y1 = obj.y1 ?? 0;
    const x2 = obj.x2 ?? 0;
    const y2 = obj.y2 ?? 0;
    return { points: toAbsolute([{ x: x1, y: y1 }, { x: x2, y: y2 }], obj), closed: false };
  }

  if ((type === 'polyline' || type === 'polygon') && Array.isArray(obj.points)) {
    const pts = obj.points.map((p: AnyObj) => ({ x: p.x, y: p.y }));
    return { points: toAbsolute(pts, obj), closed: type === 'polygon' };
  }

  if (type === 'rect') {
    const w = (obj.width ?? 0) * (obj.scaleX ?? 1);
    const h = (obj.height ?? 0) * (obj.scaleY ?? 1);
    const l = obj.left ?? 0;
    const t = obj.top ?? 0;
    return {
      points: [
        { x: l, y: t },
        { x: l + w, y: t },
        { x: l + w, y: t + h },
        { x: l, y: t + h },
        { x: l, y: t },
      ],
      closed: true,
    };
  }

  if (type === 'circle' || type === 'ellipse') {
    const rx = (obj.rx ?? obj.radius ?? 0) * (obj.scaleX ?? 1);
    const ry = (obj.ry ?? obj.radius ?? 0) * (obj.scaleY ?? 1);
    const cx = (obj.left ?? 0) + rx;
    const cy = (obj.top ?? 0) + ry;
    const pts: Pt[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
    }
    return { points: pts, closed: true };
  }

  if (type === 'group' && Array.isArray(obj.objects)) {
    // A prefab junction is a group of strokes. Concatenating them would invent
    // a path that does not exist, so each child is flattened on its own and the
    // longest is taken as the group's representative run.
    let best: { points: Pt[]; closed: boolean } | null = null;
    for (const child of obj.objects) {
      const g = geometryOf({
        ...child,
        left: (obj.left ?? 0) + (child.left ?? 0),
        top: (obj.top ?? 0) + (child.top ?? 0),
      });
      if (g && g.points.length > 1) {
        if (!best || polylineLength(g.points) > polylineLength(best.points)) best = g;
      }
    }
    return best;
  }

  return null;
}

// ── Cleaning freehand input ────────────────────────────────────────────────

/**
 * Resample to a uniform spacing.
 *
 * Curvature is a second derivative, so it is extremely sensitive to point
 * spacing. Raw pen input arrives as a dense, unevenly spaced cloud, and
 * measuring it directly reports millimetre radii on what is visibly a gentle
 * sweep. Uniform spacing is what makes the reported minimum radius mean
 * something a competitor can act on.
 */
export function resample(points: Pt[], spacingMm = RESAMPLE_MM): Pt[] {
  if (points.length < 2) return points.slice();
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

// ── Classification ─────────────────────────────────────────────────────────

const CENTRELINE_ROLES = new Set(['straight', 'arc', 's-curve', 'u-turn', 'hairpin', 'spiral']);

function classify(obj: AnyObj, hasGeometry: boolean): ElementKind {
  const role = obj.data?.type as string | undefined;
  if (role) {
    if (CENTRELINE_ROLES.has(role)) return 'centreline';
    if (role === 'junction') return 'junction';
    if (role === 'marker') return 'marker';
    if (role === 'checkpoint') return 'checkpoint';
    if (role === 'gap') return 'gap';
    if (role === 'bridge') return 'bridge';
    if (role === 'obstacle') return 'obstacle';
  }
  const type = String(obj.type || '').toLowerCase();
  if (type === 'text' || type === 'textbox' || type === 'i-text') return 'annotation';

  // An untagged path, line or polyline is a hand-drawn centreline. This is the
  // case the old validator could not see.
  if (hasGeometry && (type === 'path' || type === 'line' || type === 'polyline')) return 'centreline';
  if (hasGeometry) return 'obstacle';
  return 'annotation';
}

// ── The model ──────────────────────────────────────────────────────────────

export interface ExtractOptions {
  arenaWidthMm: number;
  arenaHeightMm: number;
  trackWidthMm: number;
}

export function extractTrackModel(canvasJSON: AnyObj, opts: ExtractOptions): TrackModel {
  const objects: AnyObj[] = canvasJSON?.objects ?? [];
  const elements: TrackElement[] = [];

  objects.forEach((obj, index) => {
    const geo = geometryOf(obj);
    const points = geo?.points ?? [];
    const kind = classify(obj, points.length > 1);
    const role = (obj.data?.type as string) ?? null;

    let lengthMm = 0;
    let minRadiusMm = Infinity;
    let turns = 0;
    let turningDeg = 0;

    if (points.length > 1) {
      lengthMm = polylineLength(points);
      if (kind === 'centreline') {
        // Radius is measured multi-scale on the raw polyline — resampling
        // finely and differencing adjacent points measures the polygon the
        // drawing is stored as, not the curve it represents.
        minRadiusMm = minTurnRadius(points, { closed: geo?.closed ?? false }).radiusMm;
        // Turns are counted on a coarser resample so hand tremor does not
        // register as cornering.
        const coarse = resampleUniform(points, 8);
        turns = countTurns(coarse);
        turningDeg = (totalTurning(coarse) * 180) / Math.PI;
      }
    }

    elements.push({
      index,
      name: obj.name ?? `Object ${index + 1}`,
      kind,
      role,
      markerType: (obj.data?.markerType as string) ?? null,
      points,
      closed: geo?.closed ?? false,
      lengthMm,
      minRadiusMm,
      turns,
      turningDeg,
      bounds: points.length ? bounds(points) : null,
    });
  });

  const centrelines = elements.filter((e) => e.kind === 'centreline' && e.points.length > 1);

  // Crossings are measured per centreline. Two separate strokes meeting is a
  // junction the designer placed; one stroke crossing itself is the thing that
  // needs a bridge or a junction declared, and it is what we report.
  const crossings: Pt[] = [];
  for (const c of centrelines) {
    const clean = resample(c.points);
    if (clean.length > 3) crossings.push(...selfIntersections(clean));
  }

  const markerEls = elements.filter((e) => e.kind === 'marker');
  const hasStart = markerEls.some((e) => e.markerType === 'start' || e.markerType === 'start-finish');
  const hasFinish = markerEls.some((e) => e.markerType === 'finish' || e.markerType === 'start-finish');

  const minRadiusMm = centrelines.reduce((m, c) => Math.min(m, c.minRadiusMm), Infinity);

  return {
    arena: { widthMm: opts.arenaWidthMm, heightMm: opts.arenaHeightMm },
    trackWidthMm: opts.trackWidthMm,
    elements,
    centrelines,
    totalLengthMm: centrelines.reduce((s, c) => s + c.lengthMm, 0),
    minRadiusMm,
    turns: centrelines.reduce((s, c) => s + c.turns, 0),
    turningDeg: centrelines.reduce((s, c) => s + c.turningDeg, 0),
    crossings,
    hasStart,
    hasFinish,
    closedCircuit:
      centrelines.length > 0 &&
      centrelines.every(
        (c) => c.closed || dist(c.points[0], c.points[c.points.length - 1]) <= JOIN_TOLERANCE_MM,
      ),
    junctions: elements.filter((e) => e.kind === 'junction').length,
    checkpoints: elements.filter((e) => e.kind === 'checkpoint').length,
    gaps: elements.filter((e) => e.kind === 'gap').length,
    markers: markerEls.length,
    bridges: elements.filter((e) => e.kind === 'bridge').length,
    obstacles: elements.filter((e) => e.kind === 'obstacle').length,
  };
}
