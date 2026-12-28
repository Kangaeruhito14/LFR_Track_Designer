/** What a check is, and the helpers every check uses to turn measurements into findings. */
import type { TrackDocument } from '../../document/types';
import { type TrackPath, trackPaths } from '../../document/paths';
import type { Vec } from '../../geometry/vec';
import { type TrackGraph, buildGraph } from '../../topology/graph';
import { type Route, findRoute } from '../../topology/route';
import { formatAngle, formatDistance, trimNumber } from '../../units';
import type { Finding, Fix, Limit, RuleItem } from '../types';

export interface CheckContext {
  readonly doc: TrackDocument;
  readonly paths: readonly TrackPath[];
  readonly graph: TrackGraph;
  readonly route: Route;
  /** True when the profile contains the given check, for rules that divide a subject between them. */
  readonly has: (check: string) => boolean;
}

export const contextOf = (doc: TrackDocument, items: readonly RuleItem[]): CheckContext => {
  const present = new Set(items.filter((i) => i.status === 'limit').map((i) => i.check));
  return { doc, paths: trackPaths(doc), graph: buildGraph(doc), route: findRoute(doc), has: (c) => present.has(c) };
};

/** One thing that was measured. */
export interface Measure {
  readonly value: number;
  readonly at: readonly Vec[];
  readonly elementIds: readonly string[];
  /** Added to the finding, for example which side was measured. */
  readonly note?: string;
}

export interface Outcome {
  /** Null when the track has nothing this rule is about. */
  readonly measures: readonly Measure[] | null;
  /**
   * What was measured, in words. It is shown for a problem too, so it has to be true either way.
   * A problem with numbers shows their range instead.
   */
  readonly summary?: string;
  /** Problems that are not a number beyond a limit. */
  readonly findings?: readonly Omit<Finding, 'id' | 'check' | 'severity' | 'clause'>[];
  /** One repair for everything this rule finds. */
  readonly fix?: Fix;
}

/** "None" or "3 on the track" */
export const onTheTrack = (list: readonly unknown[]): string => (list.length === 0 ? 'None' : `${list.length} on the track`);

export type LimitField = keyof Limit;

export interface Check {
  readonly label: string;
  readonly unit: 'mm' | 'deg' | 'm²' | '';
  /** Which numbers the rule needs. The rule editor builds its form from this. */
  readonly uses: readonly LimitField[];
  /** What a problem is called. */
  readonly problem: string;
  /** What a value below zero means, said after the number: a line can lie "12 mm beyond the edge". */
  readonly below?: string;
  /** The largest minimum this check can measure. Above it, a person has to look. */
  readonly most?: number;
  /** How far a drawn value can be off, same unit. */
  readonly uncertainty?: number;
  readonly run: (ctx: CheckContext, limit: Limit) => Outcome;
}

/** Differences below this are rounding, in any unit. */
export const EPS = 0.02;

export function show(value: number, unit: Check['unit']): string {
  if (unit === 'mm') return formatDistance(value);
  if (unit === 'deg') return formatAngle(value);
  if (unit === 'm²') return `${trimNumber(value, 2)} m²`;
  return trimNumber(value, 2);
}

/** A measured value in words. */
export function say(value: number, check: Pick<Check, 'unit' | 'below'>): string {
  const text = show(value, check.unit);
  return check.below && text.startsWith('-') ? `${text.slice(1)} ${check.below}` : text;
}

/** The limit a value breaks, or null when it is fine. */
export function brokenLimit(value: number, limit: Limit, slack = EPS): number | null {
  if (limit.min !== undefined && value < limit.min - slack) return limit.min;
  if (limit.max !== undefined && value > limit.max + slack) return limit.max;
  if (limit.target !== undefined && Math.abs(value - limit.target) > (limit.tolerance ?? 0) + slack) return limit.target;
  return null;
}

export function describeLimit(limit: Limit | undefined, unit: Check['unit']): string {
  if (!limit) return '';
  const parts: string[] = [];
  if (limit.target !== undefined) parts.push(limit.tolerance ? `${show(limit.target, unit)} ± ${show(limit.tolerance, unit)}` : show(limit.target, unit));
  if (limit.min !== undefined && limit.max !== undefined) parts.push(`${show(limit.min, unit)} to ${show(limit.max, unit)}`);
  else if (limit.min !== undefined) parts.push(`at least ${show(limit.min, unit)}`);
  else if (limit.max !== undefined) parts.push(`at most ${show(limit.max, unit)}`);
  if (limit.allowed !== undefined) parts.push(limit.allowed ? 'allowed' : 'not allowed');
  return parts.join(', ');
}

/** "120 mm" or "80 mm to 240 mm". */
export function rangeOf(measures: readonly Measure[], check: Pick<Check, 'unit' | 'below'>): string {
  const values = measures.map((m) => m.value).filter(Number.isFinite);
  if (values.length === 0) return '';
  const lo = say(Math.min(...values), check);
  const hi = say(Math.max(...values), check);
  return lo === hi ? lo : `${lo} to ${hi}`;
}
