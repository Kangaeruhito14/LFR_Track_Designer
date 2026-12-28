/** Playing back a test drive. The simulation itself runs in the worker. */
import { create } from 'zustand';
import { DEFAULT_PACE, type DriveResult } from '@/core/robot/drive';
import { testDrive, useAnalysis } from './analysis';
import { currentDoc, set, useStudio } from './store';

interface DriveState {
  readonly playing: boolean;
  /** Seconds into the run. */
  readonly t: number;
  /** 1 is real time. */
  readonly rate: number;
  /** How hard the robot is driven, 0 to 1. */
  readonly pace: number;
}

export const useDrive = create<DriveState>(() => ({ playing: false, t: 0, rate: 1, pace: DEFAULT_PACE }));

let frame = 0;

/** The run that belongs to the track as it is now. A change to the track makes it worthless. */
export const currentRun = (): DriveResult | null => {
  const { drive } = useAnalysis.getState();
  return drive && drive.of === currentDoc() ? drive.result : null;
};

/** `last` is the time of the frame before. The first frame only starts the clock: it may have begun before the click. */
function step(last: number | null): void {
  frame = requestAnimationFrame((now) => {
    const run = currentRun();
    const { playing, t, rate } = useDrive.getState();
    if (!playing || !run) return;
    const next = t + ((now - (last ?? now)) / 1000) * rate;
    if (next >= run.seconds) {
      useDrive.setState({ t: run.seconds, playing: false });
      return;
    }
    useDrive.setState({ t: next });
    step(now);
  });
}

export function play(): void {
  const run = currentRun();
  if (!run) {
    void runDrive();
    return;
  }
  cancelAnimationFrame(frame);
  useDrive.setState((s) => ({ playing: true, t: s.t >= run.seconds - 0.01 ? 0 : s.t }));
  step(null);
}
export function pause(): void {
  cancelAnimationFrame(frame);
  useDrive.setState({ playing: false });
}
export function seek(t: number): void {
  pause();
  useDrive.setState({ t });
}

/** Runs the simulation and plays it. */
export async function runDrive(): Promise<void> {
  set({ panel: 'drive' });
  pause();
  useDrive.setState({ t: 0 });
  const result = await testDrive(useDrive.getState().pace);
  if (result && result.frames.length > 0) play();
}

/** Stops the robot as soon as the track under it changes. */
export function startDriveWatch(): () => void {
  const stop = useStudio.subscribe((s, before) => {
    if (s.history.present !== before.history.present && useDrive.getState().playing) pause();
  });
  return () => {
    stop();
    pause();
  };
}
