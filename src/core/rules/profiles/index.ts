/**
 * Built-in rule profiles.
 *
 * Each one was written from the published rulebook it links to, on the date it names. Before adding
 * one, read the rulebook yourself: a rule it does not mention is entered as 'unspecified', never
 * filled in from somewhere else.
 */
import type { RuleProfile } from '../types';
import { GENERAL } from './general';
import { IUBAT } from './iubat';
import { RCJ_LINE } from './robocup-junior';
import { ROBOTCHALLENGE, ROBOTCHALLENGE_ENHANCED } from './robotchallenge';
import { ROBOTEX_ENHANCED, ROBOTEX_LINE } from './robotex';
import { ROBOTRACE } from './robotrace';

export const PROFILES: readonly RuleProfile[] = [
  GENERAL, ROBOTRACE, RCJ_LINE, ROBOTEX_LINE, ROBOTEX_ENHANCED, ROBOTCHALLENGE, ROBOTCHALLENGE_ENHANCED, IUBAT,
];

export const findProfile = (id: string): RuleProfile => PROFILES.find((p) => p.id === id) ?? GENERAL;
