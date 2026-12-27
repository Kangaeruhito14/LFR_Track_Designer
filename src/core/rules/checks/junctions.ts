/** Checks on crossings, splits and dead ends. */
import { straightRun } from '../../analysis/straight';
import type { GraphNode } from '../../topology/graph';
import { angleBetween, toDeg } from '../../geometry/vec';
import { type Check, type CheckContext, type Measure, onTheTrack } from './check';

interface CrossingInfo {
  readonly node: GraphNode;
  readonly elementIds: string[];
  /** Smaller angle between the two lines, degrees. */
  readonly angle: number;
  /** Straight distance to each side, for both lines. */
  readonly straights: { before: number; after: number }[];
}

const elementsAt = (ctx: CheckContext, node: GraphNode): string[] =>
  [...new Set(node.arms.map((a) => ctx.graph.edges[a.edge].pathId.split('/')[0]))];

function crossingsOf(ctx: CheckContext): CrossingInfo[] {
  const seen = new Set<number>();
  return ctx.graph.contacts.contacts.flatMap((c): CrossingInfo[] => {
    if (c.kind !== 'cross') return [];
    const node = ctx.graph.nodes.find((n) => n.kind === 'junction' && Math.hypot(n.point.x - c.point.x, n.point.y - c.point.y) < 3);
    if (!node || node.arms.length < 4 || seen.has(node.index)) return [];
    seen.add(node.index);
    const [a, b] = [c.a, c.b].map((place) => {
      const path = ctx.paths.find((p) => p.id === place.pathId)!;
      return { before: straightRun(ctx.doc, path, place.s, false), after: straightRun(ctx.doc, path, place.s, true) };
    });
    return [{ node, elementIds: elementsAt(ctx, node), angle: smallestAngle(node), straights: [a, b] }];
  });
}

/** Smallest angle between any two lines leaving a node, degrees. */
function smallestAngle(node: GraphNode): number {
  let best = 180;
  node.arms.forEach((a, i) => {
    for (const b of node.arms.slice(i + 1)) best = Math.min(best, toDeg(angleBetween(a.heading, b.heading)));
  });
  return best;
}

const junctionsOf = (ctx: CheckContext) => ctx.graph.nodes.filter((n) => n.kind === 'junction');

const perCrossing = (value: (c: CrossingInfo) => number, note?: string) => (ctx: CheckContext) => {
  const list = crossingsOf(ctx);
  return { measures: list.length === 0 ? null : list.map((c): Measure => ({ value: value(c), at: [c.node.point], elementIds: c.elementIds, note })) };
};

export const JUNCTION_CHECKS: Readonly<Record<string, Check>> = {
  crossings: {
    label: 'Crossings', unit: '', uses: ['allowed'], problem: 'Lines cross here',
    run: (ctx, limit) => {
      const list = crossingsOf(ctx);
      if (limit.allowed !== false) return { measures: list.length === 0 ? null : [], summary: onTheTrack(list) };
      return {
        measures: [], summary: onTheTrack(list),
        findings: list.map((c) => ({ title: 'Lines cross here', detail: 'This rulebook does not allow crossings.', at: [c.node.point], elementIds: c.elementIds })),
      };
    },
  },
  'crossing-angle': {
    label: 'Crossing angle', unit: 'deg', uses: ['target', 'tolerance', 'min'], problem: 'The lines cross at the wrong angle',
    run: perCrossing((c) => c.angle),
  },
  'crossing-straight': {
    label: 'Straight line before and after a crossing', unit: 'mm', uses: ['min'], problem: 'The line bends too close to a crossing',
    run: perCrossing((c) => Math.min(...c.straights.flatMap((s) => [s.before, s.after])), 'The shortest of the four sides.'),
  },
  'crossing-run': {
    label: 'Straight line through a crossing', unit: 'mm', uses: ['min'], problem: 'The straight part through a crossing is too short',
    run: perCrossing((c) => Math.min(...c.straights.map((s) => s.before + s.after)), 'The shorter of the two lines.'),
  },
  'junction-angle': {
    label: 'Angle between branches', unit: 'deg', uses: ['target', 'tolerance', 'min', 'max'], problem: 'Branches meet at the wrong angle',
    run: (ctx) => {
      const list = junctionsOf(ctx);
      return { measures: list.length === 0 ? null : list.map((n) => ({ value: smallestAngle(n), at: [n.point], elementIds: elementsAt(ctx, n) })) };
    },
  },
  'split-angle': {
    label: 'Road split angle', unit: 'deg', uses: ['min', 'max'], problem: 'The track splits at the wrong angle',
    run: (ctx) => {
      // A split has one way in and two ways on that both lead ahead. A side branch is something else.
      const list = junctionsOf(ctx).filter((n) => n.arms.length === 3 && smallestAngle(n) < 80);
      return { measures: list.length === 0 ? null : list.map((n) => ({ value: smallestAngle(n), at: [n.point], elementIds: elementsAt(ctx, n) })) };
    },
  },
};
