/** Checks on the field and on the objects that stand on it. */
import { straightRun } from '../../analysis/straight';
import { isVisible, poseOf } from '../../document/paths';
import type { PropElement, PropKind } from '../../document/types';
import { toDeg } from '../../geometry/vec';
import type { Check, CheckContext, Measure } from './check';
import { travelAt } from './marks';

const props = (ctx: CheckContext, ...kinds: PropKind[]): PropElement[] =>
  ctx.doc.elements.filter((e): e is PropElement => e.type === 'prop' && kinds.includes(e.kind) && isVisible(ctx.doc, e));

const perProp = (kinds: PropKind[], value: (p: PropElement, ctx: CheckContext) => number | null) => (ctx: CheckContext) => {
  const measures = props(ctx, ...kinds).flatMap((p): Measure[] => {
    const v = value(p, ctx);
    const pose = poseOf(ctx.doc, p);
    return v === null || !pose ? [] : [{ value: v, at: [pose.point], elementIds: [p.id] }];
  });
  return { measures: measures.length === 0 ? null : measures };
};

/** Straight line after an object, in the direction the robot travels. */
function straightAfter(p: PropElement, ctx: CheckContext): number | null {
  const pose = poseOf(ctx.doc, p);
  if (!pose?.on) return null;
  const { path, s } = pose.on;
  const forward = travelAt(ctx, path.id, s) ?? true;
  const edge = s + (forward ? p.alongMm / 2 : -p.alongMm / 2);
  if (!path.path.closed && (edge < 0 || edge > path.path.length)) return 0;
  return straightRun(ctx.doc, path, edge, forward);
}

const sizes = (p: PropElement): number[] => [p.alongMm, p.acrossMm, p.heightMm].sort((a, b) => b - a);

const mm = (label: string, problem: string, uses: Check['uses'], kinds: PropKind[], value: (p: PropElement, ctx: CheckContext) => number | null): Check =>
  ({ label, problem, uses, unit: 'mm', run: perProp(kinds, value) });

const field = (label: string, value: (w: number, h: number) => number, unit: Check['unit'] = 'mm'): Check => ({
  label, unit, uses: ['min', 'max', 'target', 'tolerance'], problem: 'The field has the wrong size',
  run: (ctx) => ({ measures: [{ value: value(ctx.doc.board.widthMm, ctx.doc.board.heightMm), at: [], elementIds: [] }] }),
});

export const FIELD_CHECKS: Readonly<Record<string, Check>> = {
  'field-area': field('Area of the field', (w, h) => (w * h) / 1e6, 'm²'),
  'field-long': field('Long side of the field', Math.max),
  'field-short': field('Short side of the field', Math.min),

  'obstacle-longest': mm('Obstacle, longest side', 'The obstacle is too large', ['max'], ['obstacle', 'cylinder'], (p) => sizes(p)[0]),
  'obstacle-middle': mm('Obstacle, middle side', 'The obstacle is too large', ['max'], ['obstacle', 'cylinder'], (p) => sizes(p)[1]),
  'obstacle-shortest': mm('Obstacle, shortest side', 'The obstacle is too large', ['max'], ['obstacle', 'cylinder'], (p) => sizes(p)[2]),
  'obstacle-height': mm('Height of obstacles', 'The obstacle has the wrong height', ['min', 'max'], ['obstacle', 'cylinder'], (p) => p.heightMm),
  'obstacle-edge': mm('Obstacle to the edge of the field', 'The obstacle is too close to the edge', ['min'], ['obstacle', 'cylinder'], (p, ctx) => {
    const pose = poseOf(ctx.doc, p);
    if (!pose) return null;
    const { x, y } = pose.point;
    // The largest circle around the object is on the safe side, whichever way it is turned.
    const reach = p.kind === 'cylinder' ? p.alongMm / 2 : (Math.abs(pose.heading.x) * p.alongMm + Math.abs(pose.heading.y) * p.acrossMm) / 2;
    const reachY = p.kind === 'cylinder' ? p.alongMm / 2 : (Math.abs(pose.heading.y) * p.alongMm + Math.abs(pose.heading.x) * p.acrossMm) / 2;
    return Math.min(x - reach, ctx.doc.board.widthMm - x - reach, y - reachY, ctx.doc.board.heightMm - y - reachY);
  }),
  'after-obstacle': mm('Straight line after an obstacle', 'The line bends too soon after the obstacle', ['min'], ['obstacle', 'cylinder'], straightAfter),

  'seesaw-length': mm('Length of the seesaw', 'The seesaw has the wrong length', ['min', 'max'], ['seesaw'], (p) => p.alongMm),
  'seesaw-width': mm('Width of the seesaw', 'The seesaw has the wrong width', ['min', 'max'], ['seesaw'], (p) => p.acrossMm),
  'seesaw-height': mm('Height of the seesaw axle', 'The axle is too high', ['max'], ['seesaw'], (p) => p.heightMm),
  'seesaw-angle': {
    label: 'Tilt of the seesaw', unit: 'deg', uses: ['max'], problem: 'The seesaw tilts too far',
    run: perProp(['seesaw'], (p) => toDeg(Math.asin(Math.min(1, p.heightMm / (p.alongMm / 2))))),
  },
  'after-seesaw': mm('Straight line after a seesaw', 'The line bends too soon after the seesaw', ['min'], ['seesaw'], straightAfter),

  'ramp-height': mm('Height of ramps', 'The ramp is too high', ['max'], ['ramp'], (p) => p.heightMm),
  'ramp-arm': mm('Length of each side of a ramp', 'The sides of the ramp are too short', ['min'], ['ramp'], (p) => Math.hypot(p.alongMm / 2, p.heightMm)),
  'ramp-width': mm('Width of ramps', 'The ramp is too narrow', ['min'], ['ramp'], (p) => p.acrossMm),
  'after-ramp': mm('Straight line after a ramp', 'The line bends too soon after the ramp', ['min'], ['ramp'], straightAfter),

  'bump-height': mm('Height of speed bumps', 'The speed bump is too high', ['max'], ['bump'], (p) => p.heightMm),
  'bridge-height': mm('Room under bridges', 'The bridge is too low', ['min'], ['bridge'], (p) => p.heightMm),
};
