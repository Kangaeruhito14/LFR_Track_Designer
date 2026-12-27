/** Preferences of the person at this browser. They are never part of a track. */
import type { LengthUnit } from '@/core/document/types';

export interface Settings {
  readonly theme: 'system' | 'light' | 'dark';
  /** Unit for new tracks. */
  readonly unit: LengthUnit;
  readonly gridMm: number;
  readonly showGrid: boolean;
  readonly snapToGrid: boolean;
  readonly snapToThings: boolean;
  readonly showRulers: boolean;
  readonly showRoute: boolean;
  /** Pins for problems, also while the checks are not open. */
  readonly showFindings: boolean;
  /** Radius given to corners while drawing. 0 keeps them sharp. */
  readonly cornerRadiusMm: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system', unit: 'mm', gridMm: 10, showGrid: true, snapToGrid: true, snapToThings: true, showRulers: true,
  showRoute: false, showFindings: false, cornerRadiusMm: 100,
};

const KEY = 'trackforge.settings';

export function loadSettings(): Settings {
  let raw: unknown;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return DEFAULT_SETTINGS;
  }
  if (typeof raw !== 'object' || raw === null) return DEFAULT_SETTINGS;
  const known = raw as Record<string, unknown>;
  const flag = (key: keyof Settings): boolean => (typeof known[key] === 'boolean' ? known[key] : (DEFAULT_SETTINGS[key] as boolean));
  const number = (key: keyof Settings, max: number): number => {
    const v = known[key];
    return typeof v === 'number' && v >= 0 && v <= max ? v : (DEFAULT_SETTINGS[key] as number);
  };
  const pick = <T extends string>(key: keyof Settings, options: readonly T[]): T =>
    options.includes(known[key] as T) ? (known[key] as T) : (DEFAULT_SETTINGS[key] as T);
  return {
    theme: pick('theme', ['system', 'light', 'dark']), unit: pick('unit', ['mm', 'cm', 'in']),
    gridMm: number('gridMm', 1000) || DEFAULT_SETTINGS.gridMm, cornerRadiusMm: number('cornerRadiusMm', 5000),
    showGrid: flag('showGrid'), snapToGrid: flag('snapToGrid'), snapToThings: flag('snapToThings'), showRulers: flag('showRulers'),
    showRoute: flag('showRoute'), showFindings: flag('showFindings'),
  };
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Preferences are a convenience. Without storage they last until the tab closes.
  }
}
