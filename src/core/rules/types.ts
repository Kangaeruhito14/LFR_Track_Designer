/**
 * Rulebooks as data.
 *
 * A profile lists what one published rulebook asks for. The code that measures a track lives in
 * `checks/`. Keeping the two apart means a new competition is a new data file, and a rule that a
 * rulebook leaves open stays visibly open instead of being filled with a guess.
 */
import type { RouteTurn } from '../document/types';
import type { Vec } from '../geometry/vec';

export type Severity = 'error' | 'warning' | 'info';

/** Numbers a check may compare with. Which of them apply depends on the check. */
export interface Limit {
  readonly min?: number;
  readonly max?: number;
  readonly target?: number;
  readonly tolerance?: number;
  readonly allowed?: boolean;
}

export interface RuleItem {
  /** A key of CHECKS in `checks/index.ts`. For a manual item, any unique word. */
  readonly check: string;
  /**
   * 'limit' is measured. 'unspecified' means the rulebook says nothing about it.
   * 'manual' is a requirement that software cannot judge from the drawing.
   */
  readonly status: 'limit' | 'unspecified' | 'manual';
  readonly limit?: Limit;
  readonly severity: Severity;
  /** Section of the rulebook, for example "2-3" or "5.4". */
  readonly clause?: string;
  /** What the rule asks for, in our words. */
  readonly text: string;
}

export interface RuleProfile {
  readonly id: string;
  readonly name: string;
  readonly organiser: string;
  /** Edition or revision named by the source. */
  readonly edition: string;
  readonly sourceUrl?: string;
  /** The day the source was read, YYYY-MM-DD. */
  readonly readOn?: string;
  readonly summary: string;
  /** The empty board of a new track for this rulebook. Sizes that the rulebook leaves open are our choice. */
  readonly board?: { readonly widthMm: number; readonly heightMm: number; readonly lineMm: number; readonly dark?: boolean };
  readonly items: readonly RuleItem[];
}

/** A repair the program can make by itself. Applied by `fix.ts`, always as one undoable step. */
export type Fix =
  | { readonly kind: 'snap-end'; readonly pathId: string; readonly side: 'start' | 'end'; readonly to: Vec }
  | { readonly kind: 'use-turns'; readonly turns: readonly RouteTurn[] }
  | { readonly kind: 'add-marker'; readonly marker: 'start' | 'finish' }
  | { readonly kind: 'corner-markers' }
  /** The width of the whole track, and the lines that give up a width of their own for it. */
  | { readonly kind: 'line-width'; readonly widthMm: number; readonly elementIds: readonly string[] }
  | { readonly kind: 'fit-corner'; readonly pathId: string; readonly nodeId: string; readonly radius: number };

/** One thing the checks found, with everything a person needs to judge it. */
export interface Finding {
  readonly id: string;
  readonly check: string;
  readonly severity: Severity;
  readonly title: string;
  readonly detail: string;
  readonly clause?: string;
  /** Measured value and limit, both in the unit of the check. */
  readonly measured?: number;
  readonly limit?: number;
  /** What was measured and what the rule wants, in words, for example "62 mm" and "at least 100 mm". */
  readonly value?: string;
  readonly asks?: string;
  /** How far off the measurement can be, same unit. Absent when it is exact. */
  readonly uncertainty?: number;
  /** Where to look on the board. */
  readonly at: readonly Vec[];
  readonly elementIds: readonly string[];
  readonly fix?: Fix;
}

/** The outcome of one rule. */
export interface RuleResult {
  readonly item: RuleItem;
  readonly label: string;
  readonly outcome: 'pass' | 'problem' | 'manual' | 'unspecified' | 'not-applicable';
  /** What was measured, in words, even when it passed. */
  readonly measured?: string;
  readonly findings: readonly Finding[];
  /** How many more were found than `findings` holds. */
  readonly more?: number;
}

export type ReportStatus = 'not-checked' | 'passed' | 'problems' | 'needs-review';

export interface RuleReport {
  readonly profile: RuleProfile;
  readonly status: ReportStatus;
  /** Checks of the drawing itself: joins, dead ends, missing start. They need no rulebook. */
  readonly drawing: readonly Finding[];
  readonly rules: readonly RuleResult[];
}
