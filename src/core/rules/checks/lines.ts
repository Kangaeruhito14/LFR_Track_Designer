/** Checks on the lines themselves: length, width, bends, spacing. */
import { type BendInfo, findBends } from '../../analysis/bends';
import { CLEARANCE_ERROR_MM, MAX_REACH_MM, closeApproaches, edgeGaps } from '../../analysis/clearance';
import { resolveAnchor } from '../../document/paths';
import { pointAtS } from '../../geometry/path';
import type { Check, CheckContext, Measure } from './check';

const ofBend = (b: BendInfo, value: number): Measure => ({ value, at: [b.point], elementIds: [b.elementId] });

/** Length of the lap or run. Without a complete route, all lines together. */
function courseLength(ctx: CheckContext): { value: number; complete: boolean } {
  const complete = ctx.route.status === 'reached' || ctx.route.status === 'lap';
  return { value: complete ? ctx.route.lengthMm : ctx.paths.reduce((sum, p) => sum + p.path.length, 0), complete };
}

/** Lengths of the stretches that keep one curvature: a straight, or one arc. */
function constantStretches(ctx: CheckContext): { measures: Measure[]; freeCurves: Measure[] } {
  const measures: Measure[] = [];
  const freeCurves: Measure[] = [];
  for (const p of ctx.paths) {
    const runs: { key: string; s0: number; s1: number }[] = [];
    for (const piece of p.path.pieces) {
      const { seg } = piece;
      if (seg.kind === 'cubic') {
        freeCurves.push({ value: piece.s1 - piece.s0, at: [pointAtS(p.path, (piece.s0 + piece.s1) / 2).point], elementIds: [p.elementId] });
        runs.push({ key: `free ${piece.s0}`, s0: piece.s0, s1: piece.s1 });
        continue;
      }
      const t = pointAtS(p.path, piece.s0 + 1e-3).tangent;
      const key = seg.kind === 'arc'
        ? `arc ${seg.c.x.toFixed(1)} ${seg.c.y.toFixed(1)} ${seg.r.toFixed(1)} ${Math.sign(seg.sweep)}`
        : `line ${t.x.toFixed(4)} ${t.y.toFixed(4)}`;
      const last = runs[runs.length - 1];
      if (last?.key === key) last.s1 = piece.s1;
      else runs.push({ key, s0: piece.s0, s1: piece.s1 });
    }
    if (p.path.closed && runs.length > 1 && runs[0].key === runs[runs.length - 1].key) {
      const tail = runs.pop()!;
      runs[0].s0 -= tail.s1 - tail.s0;
    }
    if (runs.length < 2) continue;
    // The first and last stretch of an open line have only one change point, so they do not count.
    for (const r of p.path.closed ? runs : runs.slice(1, -1)) {
      if (r.key.startsWith('free')) continue;
      measures.push({ value: r.s1 - r.s0, at: [pointAtS(p.path, (r.s0 + r.s1) / 2).point], elementIds: [p.elementId] });
    }
  }
  return { measures, freeCurves };
}

export const LINE_CHECKS: Readonly<Record<string, Check>> = {
  length: {
    label: 'Track length', unit: 'mm', uses: ['min', 'max'], problem: 'The track is too long or too short',
    run: (ctx) => {
      if (ctx.paths.length === 0) return { measures: null };
      const { value, complete } = courseLength(ctx);
      return { measures: [{ value, at: [], elementIds: [], note: complete ? 'Measured along the route.' : 'All lines together, because the route is not complete.' }] };
    },
  },
  'line-width': {
    label: 'Line width', unit: 'mm', uses: ['min', 'max', 'target', 'tolerance'], problem: 'The line has the wrong width',
    run: (ctx) => ({
      measures: ctx.paths.length === 0 ? null
        : ctx.paths.map((p) => ({ value: p.widthMm, at: [pointAtS(p.path, p.path.length / 2).point], elementIds: [p.elementId] })),
    }),
  },
  'min-radius': {
    label: 'Bend radius', unit: 'mm', uses: ['min'], problem: 'This bend is too tight',
    run: (ctx) => {
      const cornersCount = !ctx.has('corner-angle');
      const bends = findBends(ctx.doc).filter((b) => b.kind !== 'corner' || cornersCount);
      return bends.length === 0 ? { measures: null }
        : { measures: bends.map((b) => ({ ...ofBend(b, b.radiusMm), note: b.kind === 'corner' ? 'A sharp corner has no radius at all.' : undefined })) };
    },
  },
  'corner-angle': {
    label: 'Sharp corners', unit: 'deg', uses: ['min'], problem: 'This corner is too sharp',
    run: (ctx) => {
      const corners = findBends(ctx.doc).filter((b) => b.kind === 'corner');
      return corners.length === 0 ? { measures: null } : { measures: corners.map((b) => ofBend(b, 180 - Math.abs(b.turnDeg))) };
    },
  },
  'line-spacing': {
    label: 'Distance between neighbouring lines', unit: 'mm', uses: ['min'], problem: 'Two lines run too close together',
    uncertainty: CLEARANCE_ERROR_MM, most: MAX_REACH_MM / 2,
    run: (ctx, limit) => {
      if (ctx.paths.length === 0) return { measures: null };
      const list = closeApproaches(ctx.doc, (limit.min ?? 0) + 1);
      return {
        measures: list.map((a) => ({ value: a.centreMm, at: [a.a.point, a.b.point], elementIds: [a.a.elementId, a.b.elementId], note: 'Measured between the middles of the lines.' })),
        summary: `No neighbouring lines closer than the limit`,
      };
    },
  },
  'free-space': {
    label: 'Free space beside the line', unit: 'mm', uses: ['min'], problem: 'There is too little free space beside the line',
    uncertainty: CLEARANCE_ERROR_MM, most: MAX_REACH_MM / 2,
    run: (ctx, limit) => {
      if (ctx.paths.length === 0) return { measures: null };
      const widest = Math.max(...ctx.paths.map((p) => p.widthMm));
      const list = closeApproaches(ctx.doc, (limit.min ?? 0) + widest + 1);
      return {
        measures: list.map((a) => ({ value: a.spaceMm, at: [a.a.point, a.b.point], elementIds: [a.a.elementId, a.b.elementId], note: 'White space between the two lines.' })),
        summary: `No neighbouring lines closer than the limit`,
      };
    },
  },
  'edge-distance': {
    label: 'Distance to the edge of the field', unit: 'mm', uses: ['min'], problem: 'The line is too close to the edge',
    run: (ctx) => ({
      measures: ctx.paths.length === 0 ? null
        : edgeGaps(ctx.doc).map((g) => ({ value: g.spaceMm, at: [g.point], elementIds: [g.elementId], note: 'Measured from the side of the line.' })),
    }),
  },
  'edge-distance-centre': {
    label: 'Distance to the edge of the field', unit: 'mm', uses: ['min'], problem: 'The line is too close to the edge',
    run: (ctx) => ({
      measures: ctx.paths.length === 0 ? null
        : edgeGaps(ctx.doc).map((g) => ({ value: g.centreMm, at: [g.point], elementIds: [g.elementId], note: 'Measured from the middle of the line.' })),
    }),
  },
  'curvature-change': {
    label: 'Distance between changes of curvature', unit: 'mm', uses: ['min'], problem: 'The line changes its bend again too soon',
    run: (ctx) => {
      const { measures, freeCurves } = constantStretches(ctx);
      if (measures.length === 0 && freeCurves.length === 0) return { measures: null };
      return {
        measures,
        findings: freeCurves.map((c) => ({
          title: 'A free curve changes its bend all the time',
          detail: 'This rule expects straights and arcs. Rebuild this part with arcs to check it.',
          at: c.at, elementIds: c.elementIds,
        })),
      };
    },
  },
  'width-range': {
    label: 'Wide and narrow stretches', unit: 'mm', uses: ['min', 'max'], problem: 'The changed line width is out of range',
    run: (ctx) => {
      const spans = widthSpans(ctx);
      return { measures: spans.length === 0 ? null : spans.map((s) => ({ value: s.widthMm, at: [s.point], elementIds: [s.id] })) };
    },
  },
  'width-stretch': {
    label: 'Length of wide and narrow stretches', unit: 'mm', uses: ['min', 'max'], problem: 'The stretch with a changed width has the wrong length',
    run: (ctx) => {
      const spans = widthSpans(ctx);
      return { measures: spans.length === 0 ? null : spans.map((s) => ({ value: s.lengthMm, at: [s.point], elementIds: [s.id] })) };
    },
  },
};

const widthSpans = (ctx: CheckContext) =>
  ctx.doc.elements.flatMap((e) => {
    if (e.type !== 'span' || e.kind !== 'width' || e.hidden || e.widthMm === undefined) return [];
    const at = resolveAnchor(ctx.doc, e.at);
    return at ? [{ id: e.id, widthMm: e.widthMm, lengthMm: e.lengthMm, point: at.point }] : [];
  });
