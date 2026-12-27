/**
 * What a tool is.
 *
 * The canvas turns pointer events into places on the board and passes them on. A press can return a
 * `Drag`, which then receives every move until the pointer is released, or `cancel` when the person
 * presses Escape. While dragging, tools show drafts; only `end` makes a step in the history.
 */
import type { Vec } from '@/core/geometry/vec';
import { snapTargets, type SnapTargets } from '@/core/editing/snap';
import type { IdSet } from '@/core/document/edit';
import type { TrackDocument } from '@/core/document/types';
import { get, set, NO_OVERLAY, type Overlay } from '../state/store';

export interface At {
  /** On the board, mm. */
  readonly p: Vec;
  /** On the canvas, pixels. */
  readonly screen: Vec;
  readonly shift: boolean;
  readonly alt: boolean;
  /** Ctrl, or Cmd on a Mac. Switches snapping off while held. */
  readonly mod: boolean;
  readonly touch: boolean;
  /** How near counts as "on it", mm. */
  readonly near: number;
}

export interface Drag {
  move(at: At): void;
  end(at: At): void;
  cancel?(): void;
}

export interface Tool {
  readonly cursor: string;
  press?(at: At, clicks: number): Drag | void;
  hover?(at: At): void;
  /** Return true when the key was used. */
  key?(event: KeyboardEvent): boolean;
  /** The pointer left the canvas. */
  leave?(): void;
  /** Another tool takes over. Finish or drop what is half done. */
  stop?(): void;
}

export const overlay = (next: Overlay = NO_OVERLAY): void => set({ overlay: next });

/** A drag only begins after the pointer has moved this far, so that a click does not nudge things. */
export const SLOP = 3;
export const moved = (a: At, b: At): boolean => Math.hypot(a.screen.x - b.screen.x, a.screen.y - b.screen.y) > (a.touch ? SLOP * 3 : SLOP);

export function targetsFor(doc: TrackDocument, without?: IdSet, extra?: readonly Vec[]): SnapTargets {
  const { settings } = get();
  return snapTargets(doc, { gridMm: settings.snapToGrid ? settings.gridMm : 0, things: settings.snapToThings }, without, extra);
}
export const NO_TARGETS: SnapTargets = { ends: [], points: [], xs: [], ys: [], paths: [], gridMm: 0 };
