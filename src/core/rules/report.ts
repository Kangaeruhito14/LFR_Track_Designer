/**
 * Runs a rule profile against a track.
 *
 * The result never says that a track is approved or official. It says what was measured, against
 * which clause, and which points a person still has to judge.
 */
import type { TrackDocument } from '../document/types';
import { countOf } from '../units';
import { CHECKS } from './checks';
import { type CheckContext, brokenLimit, contextOf, describeLimit, rangeOf, say, show } from './checks/check';
import { checkDrawing } from './drawing';
import { findProfile } from './profiles';
import type { Finding, ReportStatus, RuleItem, RuleProfile, RuleReport, RuleResult, Severity } from './types';

/** More findings than this for one rule do not help anyone. */
const MOST = 60;

/** The profile a document is checked against: its own copy, or a built-in one. */
export const profileOf = (doc: TrackDocument): RuleProfile => doc.rules.custom ?? findProfile(doc.rules.profileId);

function runItem(ctx: CheckContext, item: RuleItem, index: number): RuleResult {
  // The name comes from the document, so it must not reach what every object inherits.
  const check = Object.hasOwn(CHECKS, item.check) ? CHECKS[item.check] : undefined;
  const label = check?.label ?? item.text;
  if (item.status === 'unspecified') return { item, label, outcome: 'unspecified', findings: [] };
  if (item.status === 'manual' || !check) return { item, label, outcome: 'manual', findings: [] };

  const limit = item.limit ?? {};
  if (check.most !== undefined && (limit.min ?? 0) > check.most) {
    return { item, label, outcome: 'manual', findings: [], measured: `Distances above ${show(check.most, check.unit)} are not measured` };
  }
  const outcome = check.run(ctx, limit);
  if (outcome.measures === null) return { item, label, outcome: 'not-applicable', findings: [] };

  const base = { check: item.check, severity: item.severity, clause: item.clause };
  const findings: Finding[] = (outcome.findings ?? []).map((f, i) => ({ ...base, ...f, id: `${index}-${item.check}-f${i}` }));
  for (const m of outcome.measures) {
    const broken = brokenLimit(m.value, limit, check.uncertainty ?? undefined);
    if (broken === null) continue;
    const value = say(m.value, check);
    findings.push({
      ...base, id: `${index}-${item.check}-${findings.length}`, title: check.problem,
      detail: `It measures ${value}. The rule asks for ${describeLimit(limit, check.unit)}.${m.note ? ` ${m.note}` : ''}`,
      measured: m.value, limit: broken, value, asks: describeLimit(limit, check.unit), at: m.at, elementIds: m.elementIds,
      ...(check.uncertainty ? { uncertainty: check.uncertainty } : {}),
    });
  }
  // Worst first, so the list starts with what matters most.
  findings.sort((a, b) => Math.abs((b.measured ?? 0) - (b.limit ?? 0)) - Math.abs((a.measured ?? 0) - (a.limit ?? 0)));
  if (outcome.fix && findings.length > 0) findings[0] = { ...findings[0], fix: outcome.fix };
  const measured = findings.length === 0 && outcome.summary ? outcome.summary : rangeOf(outcome.measures, check) || outcome.summary;
  return {
    item, label, outcome: findings.length > 0 ? 'problem' : 'pass', measured, findings: findings.slice(0, MOST),
    ...(findings.length > MOST ? { more: findings.length - MOST } : {}),
  };
}

export function checkTrack(doc: TrackDocument, profile: RuleProfile = profileOf(doc)): RuleReport {
  const drawing = checkDrawing(doc);
  if (doc.elements.length === 0) return { profile, status: 'not-checked', drawing, rules: [] };
  const ctx = contextOf(doc, profile.items);
  const rules = profile.items.map((item, i) => runItem(ctx, item, i));
  const problems = [...drawing, ...rules.flatMap((r) => r.findings)].some((f) => f.severity !== 'info');
  const status: ReportStatus = problems ? 'problems' : rules.some((r) => r.outcome === 'manual') ? 'needs-review' : 'passed';
  return { profile, status, drawing, rules };
}

/** All findings of a report in one list, most serious first. */
export function allFindings(report: RuleReport): Finding[] {
  const order = { error: 0, warning: 1, info: 2 } as const;
  return [...report.drawing, ...report.rules.flatMap((r) => r.findings)].sort((a, b) => order[a.severity] - order[b.severity]);
}

/** One problem with every place it was found at. A width that is wrong on 14 lines is one problem, not 14. */
export interface Problem {
  readonly id: string;
  readonly severity: Severity;
  readonly title: string;
  /** What is true for all places. Empty when each place has its own story. */
  readonly detail: string;
  readonly clause?: string;
  readonly places: readonly Finding[];
  /** Places beyond those in the list. */
  readonly more: number;
}

function sharedDetail(places: readonly Finding[]): string {
  const [first] = places;
  if (places.every((f) => f.detail === first.detail)) return first.detail;
  if (!first.asks || places.some((f) => f.measured === undefined || f.asks !== first.asks)) return '';
  const byValue = [...places].sort((a, b) => a.measured! - b.measured!);
  const [low, high] = [byValue[0].value, byValue[byValue.length - 1].value];
  return `Measured: ${low === high ? low : `${low} to ${high}`}. The rule asks for ${first.asks}.`;
}

const grouped = new WeakMap<RuleReport, readonly Problem[]>();

/** All findings of a report, the same problem in one entry, most serious first. */
export function problemsOf(report: RuleReport): readonly Problem[] {
  let problems = grouped.get(report);
  if (!problems) grouped.set(report, (problems = group(report)));
  return problems;
}

function group(report: RuleReport): Problem[] {
  const more = new Map(report.rules.map((r) => [r.findings[0]?.id, r.more ?? 0]));
  const groups = new Map<string, Finding[]>();
  for (const f of allFindings(report)) {
    const key = JSON.stringify([f.severity, f.check, f.clause, f.title, f.asks]);
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return [...groups.values()].map((places) => ({
    id: places[0].id, severity: places[0].severity, title: places[0].title, detail: sharedDetail(places), clause: places[0].clause, places,
    more: places.reduce((sum, f) => sum + (more.get(f.id) ?? 0), 0),
  }));
}

/** "1 problem" and "2 warnings", most serious first. Mere notes do not count. */
export const countsOf = (problems: readonly Problem[]): string[] =>
  ([['error', 'problem'], ['warning', 'warning']] as const).flatMap(([severity, word]) => {
    const count = problems.filter((p) => p.severity === severity).length;
    return count > 0 ? [countOf(count, word)] : [];
  });

/** The result of one rule, on screen and on paper. */
export const OUTCOME_TEXT: Readonly<Record<RuleResult['outcome'], string>> = {
  pass: 'Met', problem: 'Not met', manual: 'A person has to judge', unspecified: 'Not in the rulebook', 'not-applicable': 'Nothing on this track',
};

export const STATUS_TEXT: Readonly<Record<ReportStatus, string>> = {
  'not-checked': 'Nothing to check yet',
  passed: 'No problems found',
  problems: 'Problems found',
  'needs-review': 'No problems found. Some rules need a person to judge them',
};
