/**
 * Brings older files up to the current schema, one version at a time.
 *
 * To add a version: raise SCHEMA_VERSION in `types.ts`, then add a step here keyed by the version it
 * upgrades FROM. Steps work on raw data and never look at the current types, because those will
 * change again. Keep every step forever, with a file in `tests/fixtures` that needs it.
 */
import { SCHEMA_VERSION } from './types';

type Raw = Record<string, unknown>;

const STEPS: Readonly<Record<number, (raw: Raw) => Raw>> = {};

export function migrate(raw: Raw): { raw: Raw } | { error: string } {
  let version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : NaN;
  if (!Number.isInteger(version) || version < 1) return { error: 'This track file does not say which version it is.' };
  if (version > SCHEMA_VERSION) {
    return { error: 'This track was made with a newer version of TrackForge. Reload the page to update, then open it again.' };
  }
  let current = raw;
  while (version < SCHEMA_VERSION) {
    const step = STEPS[version];
    if (!step) return { error: `Tracks from version ${version} can no longer be opened.` };
    current = { ...step(current), schemaVersion: version + 1 };
    version += 1;
  }
  return { raw: current };
}
