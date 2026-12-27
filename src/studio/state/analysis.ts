/**
 * Asks the worker for checks after every change, and for test drives on request.
 *
 * A check that takes too long is stopped by ending the worker. The studio then says that the track
 * was not checked, instead of showing old results as if they were current.
 */
import { create } from 'zustand';
import type { TrackDocument } from '@/core/document/types';
import type { DriveResult } from '@/core/robot/drive';
import type { Analysis, Answer, Request } from '../analysis.worker';
import { get as studio, useStudio } from './store';

interface AnalysisState {
  readonly result: Analysis | null;
  /** The document the result belongs to. */
  readonly of: TrackDocument | null;
  readonly state: 'waiting' | 'done' | 'too-slow' | 'failed';
  readonly drive: { readonly of: TrackDocument; readonly result: DriveResult; readonly pace: number } | null;
  readonly driving: 'idle' | 'running' | 'too-slow' | 'failed';
}

export const useAnalysis = create<AnalysisState>(() => ({ result: null, of: null, state: 'waiting', drive: null, driving: 'idle' }));

const PATIENCE = { analyse: 10_000, drive: 25_000 } as const;
const PAUSE = 180;

class Line {
  private worker: Worker | null = null;
  private count = 0;
  private open: { id: number; stop: (reason: 'too-slow' | 'dropped') => void; give: (a: Answer) => void } | null = null;

  /** Only the newest question matters: an older one still in work is dropped. */
  ask(request: Request extends infer R ? (R extends Request ? Omit<R, 'id'> : never) : never): Promise<Answer | 'too-slow' | 'dropped'> {
    this.open?.stop('dropped');
    const id = ++this.count;
    this.worker ??= new Worker(new URL('../analysis.worker.ts', import.meta.url), { type: 'module' });
    const worker = this.worker;
    return new Promise((resolve) => {
      const finish = (answer: Answer | 'too-slow' | 'dropped') => {
        clearTimeout(timer);
        this.open = null;
        if (answer === 'too-slow' || answer === 'dropped') this.end();
        resolve(answer);
      };
      const timer = setTimeout(() => finish('too-slow'), PATIENCE[request.kind]);
      this.open = { id, stop: finish, give: finish };
      worker.onmessage = ({ data }: MessageEvent<Answer>) => { if (data.id === this.open?.id) this.open.give(data); };
      worker.onerror = () => { if (this.open?.id === id) { this.end(); finish({ id, kind: 'failed', message: 'The check stopped unexpectedly.' }); } };
      worker.postMessage({ ...request, id } as Request);
    });
  }
  end(): void {
    this.worker?.terminate();
    this.worker = null;
  }
}

const checks = new Line();
const drives = new Line();

let busy = false;
let again = false;

/** Checks the current document. When it changes meanwhile, the newest version follows directly after. */
async function analyse(): Promise<void> {
  again = busy;
  useAnalysis.setState({ state: 'waiting' });
  if (busy) return;
  busy = true;
  do {
    again = false;
    const doc = studio().history.present;
    const answer = await checks.ask({ kind: 'analyse', doc });
    if (answer === 'dropped') break;
    if (answer === 'too-slow') useAnalysis.setState({ state: 'too-slow', result: null, of: doc });
    else if (answer.kind === 'analyse') useAnalysis.setState({ state: 'done', result: answer.result, of: doc });
    else useAnalysis.setState({ state: 'failed', result: null, of: doc });
  } while (again);
  busy = false;
}

export function startAnalysis(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void analyse(), PAUSE);
  };
  const stop = useStudio.subscribe((s, before) => {
    if (s.phase === 'ready' && (s.history.present !== before.history.present || before.phase !== 'ready')) soon();
  });
  if (studio().phase === 'ready') soon();
  return () => {
    stop();
    clearTimeout(timer);
    busy = false;
    checks.end();
    drives.end();
  };
}

/** Sends the robot round the track. Resolves to null when there is no result. */
export async function testDrive(pace: number): Promise<DriveResult | null> {
  const doc = studio().history.present;
  useAnalysis.setState({ driving: 'running' });
  const answer = await drives.ask({ kind: 'drive', doc, pace });
  if (answer === 'dropped') return null;
  if (answer === 'too-slow' || answer.kind !== 'drive') {
    useAnalysis.setState({ driving: answer === 'too-slow' ? 'too-slow' : 'failed', drive: null });
    return null;
  }
  useAnalysis.setState({ driving: 'idle', drive: { of: doc, result: answer.result, pace } });
  return answer.result;
}
