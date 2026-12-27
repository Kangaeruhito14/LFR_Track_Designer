/** Four calm tracks to begin with. All of them stay inside the general suggestions. */
import type { TrackDocument } from '@/core/document/types';
import { Draft } from './draft';

/** Small enough to print at home on A4 pages. */
export const desk = (): TrackDocument => new Draft('Desk track', 841, 594, { line: { widthMm: 15, color: '#000000' } })
  .line('lap', [
    [110, 110, 90], [731, 110, 90], [731, 484, 90], [545, 484, 90], [545, 290, 90], [330, 290, 90], [330, 484, 90], [110, 484, 90],
  ], true)
  .mark('startFinish', 'lap', [400, 110], { alongMm: 15, acrossMm: 90 })
  .doc;

export const oval = (): TrackDocument => new Draft('Training oval', 2400, 1200)
  .part('oval', 'oval', 1200, 600, { length: 2000, width: 800 })
  .mark('startFinish', 'oval/0', [1200, 200])
  .doc;

export const eight = (): TrackDocument => new Draft('Figure eight', 2400, 1200)
  .part('eight', 'eight', 1200, 600, { radius: 340, angle: 90 })
  .mark('startFinish', 'eight/0', [1681, 940])
  .doc;

export const sprint = (): TrackDocument => new Draft('First sprint', 2400, 1200)
  .line('run', [[200, 950], [680, 950, 200], [680, 260, 200], [1200, 260, 200], [1200, 950, 200], [1720, 950, 200], [1720, 260, 200], [2200, 260]])
  .mark('start', 'run', 0)
  .mark('finish', 'run', [2200, 260])
  .doc;
