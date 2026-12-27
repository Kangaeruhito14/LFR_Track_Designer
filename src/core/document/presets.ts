/** What a new marker, prop or stretch of line looks like before anyone changes it. */
import type { MarkerElement, MarkerKind, PropKind } from './types';

export interface MarkerPreset extends Pick<MarkerElement, 'look' | 'alongMm' | 'acrossMm' | 'offsetMm' | 'color' | 'label'> {
  readonly name: string;
  readonly hint: string;
}

/** Sideways positions assume the default 20 mm line. `markerPreset` adjusts them to other widths. */
export const MARKER_PRESETS: Readonly<Record<MarkerKind, MarkerPreset>> = {
  start: { name: 'Start', hint: 'Where the robot sets off', look: 'box', alongMm: 100, acrossMm: 100, offsetMm: 0, color: 'line', label: 'START' },
  finish: { name: 'Finish', hint: 'Where the run ends', look: 'box', alongMm: 100, acrossMm: 100, offsetMm: 0, color: 'line', label: 'FINISH' },
  startFinish: { name: 'Start and finish', hint: 'One line for a closed lap', look: 'box', alongMm: 20, acrossMm: 220, offsetMm: 0, color: 'line', label: 'START / FINISH' },
  checkpoint: { name: 'Checkpoint', hint: 'A numbered place to restart from', look: 'box', alongMm: 30, acrossMm: 30, offsetMm: 60, color: 'line', label: '1' },
  turn: { name: 'Turn marker', hint: 'A green square just before a junction', look: 'box', alongMm: 25, acrossMm: 25, offsetMm: 22.5, color: '#00a651' },
  corner: { name: 'Corner marker', hint: 'Shows where the bend changes, on the left', look: 'box', alongMm: 20, acrossMm: 50, offsetMm: -65, color: 'line' },
  mark: { name: 'Mark', hint: 'A plain block beside or on the line', look: 'box', alongMm: 30, acrossMm: 15, offsetMm: 32.5, color: 'line' },
  arrow: { name: 'Arrow', hint: 'Shows the direction of travel', look: 'arrow', alongMm: 90, acrossMm: 50, offsetMm: 75, color: 'line' },
};

/** A preset that keeps the same white space to the line, whatever its width. */
export function markerPreset(kind: MarkerKind, lineWidthMm: number): MarkerPreset {
  const preset = MARKER_PRESETS[kind];
  if (preset.offsetMm === 0) return preset;
  return { ...preset, offsetMm: preset.offsetMm + (Math.sign(preset.offsetMm) * (lineWidthMm - 20)) / 2 };
}

export interface PropPreset {
  readonly name: string;
  readonly hint: string;
  readonly alongMm: number;
  readonly acrossMm: number;
  readonly heightMm: number;
}

export const PROP_PRESETS: Readonly<Record<PropKind, PropPreset>> = {
  obstacle: { name: 'Obstacle', hint: 'A box the robot has to drive around', alongMm: 100, acrossMm: 200, heightMm: 150 },
  cylinder: { name: 'Bottle', hint: 'A round obstacle', alongMm: 90, acrossMm: 90, heightMm: 200 },
  bridge: { name: 'Bridge', hint: 'Lets one line pass over another', alongMm: 700, acrossMm: 250, heightMm: 250 },
  ramp: { name: 'Ramp', hint: 'Up and down again', alongMm: 700, acrossMm: 300, heightMm: 100 },
  seesaw: { name: 'Seesaw', hint: 'Tips over as the robot crosses it', alongMm: 600, acrossMm: 300, heightMm: 80 },
  bump: { name: 'Speed bump', hint: 'A low bar across the line', alongMm: 20, acrossMm: 250, heightMm: 10 },
};

export const DEFAULT_DASH = { onMm: 30, offMm: 20 } as const;
/** Width of the dark block behind a light line. */
export const DEFAULT_BAND_MM = 80;
