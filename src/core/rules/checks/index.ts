/**
 * All checks by name. A rule profile refers to a check by its key here.
 *
 * To add one: write it in the file for its subject. The rule editor, the report and the tests pick
 * it up from this list.
 */
import type { Check } from './check';
import { JUNCTION_CHECKS } from './junctions';
import { LINE_CHECKS } from './lines';
import { MARK_CHECKS } from './marks';
import { FIELD_CHECKS } from './props';

export const CHECKS: Readonly<Record<string, Check>> = {
  ...LINE_CHECKS, ...JUNCTION_CHECKS, ...MARK_CHECKS, ...FIELD_CHECKS,
};
