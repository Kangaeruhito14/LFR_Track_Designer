/** Checks on gaps, start and finish, and markers. */
import { findBends } from '../../analysis/bends';
import { straightRun } from '../../analysis/straight';
import { bendChanges } from '../../analysis/stretches';
import { type AnchorPoint, type TrackPath, isVisible, resolveAnchor } from '../../document/paths';
import type { MarkerElement, SpanElement } from '../../document/types';
import { pointAtS } from '../../geometry/path';
import type { Vec } from '../../geometry/vec';
import { type Check, type CheckContext, type Measure, onTheTrack } from './check';

interface GapInfo {
  readonly id: string;
  readonly at: AnchorPoint;
  readonly lengthMm: number;
  /** Direction of travel along the line, when the route passes here. */
  readonly forward: boolean | null;
  /** Ends of the gap on the line: the lower and the higher position. */
  readonly lo: number;
  readonly hi: number;
}

/** Which way the route travels over a place, or null when it does not. */
export function travelAt(ctx: CheckContext, pathId: string, s: number): boolean | null {
  const path = ctx.paths.find((p) => p.id === pathId);
  const loop = path?.path.closed ? path.path.length : 0;
  for (const leg of ctx.route.legs) {
    if (leg.pathId !== pathId) continue;
    for (const at of loop ? [s, s + loop, s - loop] : [s]) {
      if (at >= Math.min(leg.from, leg.to) - 1e-6 && at <= Math.max(leg.from, leg.to) + 1e-6) return leg.to >= leg.from;
    }
  }
  return null;
}

function gapsOf(ctx: CheckContext): GapInfo[] {
  return ctx.doc.elements.flatMap((e): GapInfo[] => {
    if (e.type !== 'span' || e.kind !== 'gap' || !isVisible(ctx.doc, e)) return [];
    const at = resolveAnchor(ctx.doc, (e as SpanElement).at);
    if (!at) return [];
    return [{ id: e.id, at, lengthMm: e.lengthMm, forward: travelAt(ctx, at.path.id, at.s), lo: at.s - e.lengthMm / 2, hi: at.s + e.lengthMm / 2 }];
  });
}

/** Distance along the line from one end of a gap to the nearest other gap in that direction. */
function toNextGap(gap: GapInfo, all: readonly GapInfo[], forward: boolean): number {
  const loop = gap.at.path.path.closed ? gap.at.path.path.length : 0;
  let best = Infinity;
  for (const other of all) {
    if (other === gap || other.at.path.id !== gap.at.path.id) continue;
    for (const shift of loop ? [-loop, 0, loop] : [0]) {
      const d = forward ? other.lo + shift - gap.hi : gap.lo - (other.hi + shift);
      if (d > -1e-6) best = Math.min(best, d);
    }
  }
  return best;
}

const measureGaps = (value: (g: GapInfo, all: GapInfo[], ctx: CheckContext) => number | null, note?: string) => (ctx: CheckContext) => {
  const all = gapsOf(ctx);
  const measures = all.flatMap((g): Measure[] => {
    const v = value(g, all, ctx);
    return v === null ? [] : [{ value: v, at: [g.at.point], elementIds: [g.id], note }];
  });
  return { measures: all.length === 0 || measures.length === 0 ? null : measures };
};

/** Directions to look in: the way the robot travels, or both when the route does not pass here. */
const directions = (forward: boolean | null): boolean[] => (forward === null ? [true, false] : [forward]);

const markers = (ctx: CheckContext, ...kinds: MarkerElement['kind'][]): MarkerElement[] =>
  ctx.doc.elements.filter((e): e is MarkerElement => e.type === 'marker' && kinds.includes(e.kind) && isVisible(ctx.doc, e));

const sizeCheck = (label: string, problem: string, kinds: MarkerElement['kind'][], side: 'alongMm' | 'acrossMm' | 'both'): Check => ({
  label, problem, unit: 'mm', uses: ['target', 'tolerance', 'min', 'max'],
  run: (ctx, limit) => {
    const list = markers(ctx, ...kinds);
    if (list.length === 0) return { measures: null };
    return {
      measures: list.map((m) => {
        const both = [m.alongMm, m.acrossMm];
        const target = limit.target ?? both[0];
        const value = side === 'both' ? both.reduce((x, v) => (Math.abs(v - target) > Math.abs(x - target) ? v : x)) : m[side];
        return { value, at: placeOf(ctx, m), elementIds: [m.id] };
      }),
    };
  },
});

function placeOf(ctx: CheckContext, m: MarkerElement): Vec[] {
  if (m.place.on === 'board') return [{ x: m.place.x, y: m.place.y }];
  const at = resolveAnchor(ctx.doc, m.place.at);
  return at ? [at.point] : [];
}

/** A marker this close to the change of bend, along the line, stands at it. mm. */
const AT_CHANGE = 5;

export interface MissingMarker {
  readonly path: TrackPath;
  readonly s: number;
  readonly point: Vec;
  /** The robot comes along the line in the direction it was drawn. */
  readonly forward: boolean;
}

/** Changes of bend without a marker on their left, and corner markers that stand anywhere else. */
export function cornerMarkers(ctx: CheckContext): { changes: number; missing: MissingMarker[]; stray: { id: string; point: Vec }[] } {
  const placed = markers(ctx, 'corner').flatMap((m) => {
    const at = m.place.on === 'path' ? resolveAnchor(ctx.doc, m.place.at) : null;
    return at ? [{ id: m.id, at, left: m.offsetMm < 0 !== Boolean(m.reversed), used: false }] : [];
  });
  const missing: MissingMarker[] = [];
  let changes = 0;
  for (const path of ctx.paths) {
    const { closed, length } = path.path;
    for (const s of bendChanges(path)) {
      changes++;
      const forward = travelAt(ctx, path.id, s) ?? true;
      const found = placed.find((m) => {
        const d = Math.abs(m.at.s - s);
        return m.at.path.id === path.id && m.left === forward && Math.min(d, closed ? length - d : d) <= AT_CHANGE;
      });
      if (found) found.used = true;
      else missing.push({ path, s, point: pointAtS(path.path, s).point, forward });
    }
  }
  return { changes, missing, stray: placed.filter((m) => !m.used).map((m) => ({ id: m.id, point: m.at.point })) };
}

export const MARK_CHECKS: Readonly<Record<string, Check>> = {
  gaps: {
    label: 'Gaps in the line', unit: '', uses: ['allowed'], problem: 'The line has a gap here',
    run: (ctx, limit) => {
      const list = gapsOf(ctx);
      if (limit.allowed !== false) return { measures: list.length === 0 ? null : [], summary: onTheTrack(list) };
      return {
        measures: [], summary: onTheTrack(list),
        findings: list.map((g) => ({ title: 'The line has a gap here', detail: 'This rulebook does not allow gaps.', at: [g.at.point], elementIds: [g.id] })),
      };
    },
  },
  'gap-length': {
    label: 'Length of gaps', unit: 'mm', uses: ['min', 'max', 'target', 'tolerance'], problem: 'The gap has the wrong length',
    run: measureGaps((g) => g.lengthMm),
  },
  'gap-on-straight': {
    label: 'Gaps on straight line only', unit: '', uses: ['allowed'], problem: 'The gap is in a bend',
    run: (ctx) => {
      const list = gapsOf(ctx);
      if (list.length === 0) return { measures: null };
      const bent = list.filter((g) => straightRun(ctx.doc, g.at.path, g.lo, true) < g.lengthMm - 0.5);
      return {
        measures: [], summary: bent.length === 0 ? 'All gaps are on straight line' : `${list.length - bent.length} of ${list.length} on straight line`,
        findings: bent.map((g) => ({
          title: 'The gap is in a bend', detail: 'A robot cannot tell which way the line goes on. Move the gap to a straight part.',
          at: [g.at.point], elementIds: [g.id],
        })),
      };
    },
  },
  'gap-before': {
    label: 'Straight line before a gap', unit: 'mm', uses: ['min'], problem: 'There is too little straight line before the gap',
    run: measureGaps((g, all, ctx) => Math.min(...directions(g.forward).map((ahead) =>
      Math.min(straightRun(ctx.doc, g.at.path, ahead ? g.lo : g.hi, !ahead), toNextGap(g, all, !ahead)))), 'Unbroken straight line leading up to the gap.'),
  },
  'gap-to-curve': {
    label: 'Unbroken line between a gap and the next bend', unit: 'mm', uses: ['min'], problem: 'A bend follows too soon after the gap',
    run: measureGaps((g, all, ctx) => {
      const runs = directions(g.forward).flatMap((ahead) => {
        const run = straightRun(ctx.doc, g.at.path, ahead ? g.hi : g.lo, ahead);
        // When another gap comes first, that one is measured instead.
        return toNextGap(g, all, ahead) < run ? [] : [run];
      });
      return runs.length > 0 ? Math.min(...runs) : null;
    }),
  },
  'gap-spacing': {
    label: 'Line between two gaps', unit: 'mm', uses: ['min'], problem: 'Two gaps are too close together',
    run: measureGaps((g, all) => {
      const next = toNextGap(g, all, true);
      return next === Infinity ? null : next;
    }),
  },
  'corner-markers': {
    label: 'Markers where the bend changes', unit: '', uses: [], problem: 'There is no marker where the bend changes',
    run: (ctx) => {
      if (ctx.paths.length === 0) return { measures: null };
      const { changes, missing, stray } = cornerMarkers(ctx);
      if (changes === 0 && stray.length === 0) return { measures: null };
      return {
        measures: [], summary: missing.length === 0 ? `All ${changes} places have one` : `${changes - missing.length} of ${changes} places have one`,
        findings: [
          ...missing.map((m, i) => ({
            title: 'There is no marker where the bend changes', detail: 'It belongs on the left of the line, seen in the direction of travel.',
            at: [m.point], elementIds: [m.path.elementId], ...(i === 0 ? { fix: { kind: 'corner-markers' as const } } : {}),
          })),
          ...stray.map((m) => ({
            title: 'This corner marker is in the wrong place', detail: 'The bend does not change here, or the marker is on the right of the line.',
            at: [m.point], elementIds: [m.id],
          })),
        ],
      };
    },
  },
  'start-is-finish': {
    label: 'Start and finish in the same place', unit: '', uses: ['allowed'], problem: 'Start and finish are in different places',
    run: (ctx) => {
      const { start, finish } = ctx.route;
      if (!start || !finish) return { measures: null };
      if (start.markerId === finish.markerId || Math.hypot(start.point.x - finish.point.x, start.point.y - finish.point.y) < 1) {
        return { measures: [], summary: 'They are in the same place' };
      }
      return {
        measures: [],
        findings: [{
          title: 'Start and finish are in different places', detail: 'This rulebook uses one zone for both. Use a combined start and finish marker.',
          at: [start.point, finish.point], elementIds: [start.markerId, finish.markerId].map((id) => id),
        }],
      };
    },
  },
  'start-straight': {
    label: 'Straight line around start and finish', unit: 'mm', uses: ['min'], problem: 'The line bends too close to the start or finish',
    run: (ctx) => {
      const marks = [ctx.route.start, ctx.route.finish].flatMap((m) => (m ? [m] : []));
      const unique = marks.filter((m, i) => marks.findIndex((o) => o.markerId === m.markerId) === i);
      if (unique.length === 0) return { measures: null };
      return {
        measures: unique.map((m) => ({
          value: Math.min(straightRun(ctx.doc, m.path, m.s, true), straightRun(ctx.doc, m.path, m.s, false)),
          at: [m.point], elementIds: [m.markerId], note: 'The shorter side.',
        })),
      };
    },
  },
  'finish-to-start': {
    label: 'Distance from finish to start', unit: 'mm', uses: ['target', 'tolerance', 'min', 'max'], problem: 'Finish and start are the wrong distance apart',
    run: (ctx) => {
      const { start, finish } = ctx.route;
      if (!start || !finish || start.markerId === finish.markerId || start.path.id !== finish.path.id || !start.path.path.closed) return { measures: null };
      const loop = start.path.path.length;
      const forward = travelAt(ctx, start.path.id, start.s) ?? true;
      const value = (((forward ? start.s - finish.s : finish.s - start.s) % loop) + loop) % loop;
      return { measures: [{ value, at: [finish.point, start.point], elementIds: [finish.markerId, start.markerId], note: 'Measured onward from the finish to the start.' }] };
    },
  },
  'turn-marker-size': sizeCheck('Size of turn markers', 'A turn marker has the wrong size', ['turn'], 'both'),
  'finish-along': sizeCheck('Finish strip, along the line', 'The finish strip has the wrong size', ['finish', 'startFinish'], 'alongMm'),
  'finish-across': sizeCheck('Finish strip, across the line', 'The finish strip has the wrong size', ['finish', 'startFinish'], 'acrossMm'),
  'closed-track': {
    label: 'Closed lap', unit: '', uses: ['allowed'], problem: 'The track is not a closed lap',
    run: (ctx) => {
      if (ctx.paths.length === 0) return { measures: null };
      const lap = ctx.route.status === 'lap' || (ctx.route.status === 'reached' && ctx.route.start?.markerId === ctx.route.finish?.markerId);
      const open = ctx.graph.nodes.filter((n) => n.kind === 'end');
      if (lap || open.length === 0) return { measures: [], summary: 'Yes' };
      return {
        measures: [],
        findings: [{ title: 'The track is not a closed lap', detail: 'A robot cannot drive round and come back to the start.', at: open.map((n) => n.point), elementIds: [] }],
      };
    },
  },
  zigzags: {
    label: 'Corners in a row', unit: 'mm', uses: ['min'], problem: 'Two corners are too close together',
    run: (ctx) => {
      const corners = findBends(ctx.doc).filter((b) => b.kind === 'corner');
      const measures: Measure[] = [];
      for (let i = 1; i < corners.length; i++) {
        const [a, b] = [corners[i - 1], corners[i]];
        if (a.pathId === b.pathId) measures.push({ value: b.s - a.s, at: [a.point, b.point], elementIds: [a.elementId] });
      }
      return { measures: measures.length === 0 ? null : measures };
    },
  },
};
