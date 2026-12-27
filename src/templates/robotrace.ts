/**
 * A course in the Robotrace manner: white line on black, only straights and arcs, a marker at every
 * change of bend, one right-angle crossing, and the goal one metre behind the start.
 */
import type { TrackDocument } from '@/core/document/types';
import { addCornerMarkers } from '@/core/rules/fix';
import { Draft } from './draft';

export function robotrace(): TrackDocument {
  const d = new Draft('Robotrace practice', 4000, 2600, {
    board: { widthMm: 4000, heightMm: 2600, color: '#000000' }, line: { widthMm: 19, color: '#ffffff' }, rules: { profileId: 'robotrace-ntf' },
  });
  d.line('lap', [
    [300, 2300, 300], [3700, 2300, 250], [3700, 1800, 300], [3400, 1500, 300], [3400, 1150, 300], [3700, 850, 300], [3700, 300, 300],
    [2400, 300, 250], [2400, 1700, 200], [1300, 1700, 200], [1300, 1000, 200], [3100, 1000, 200], [3100, 1950, 150], [700, 1950, 200], [700, 300, 200], [300, 300, 200],
  ], true);
  const gate = { alongMm: 20, acrossMm: 50, offsetMm: 65 };
  d.mark('finish', 'lap', [1500, 2300], { ...gate, label: 'GOAL' });
  d.mark('start', 'lap', [2500, 2300], gate);
  return addCornerMarkers(d.doc);
}
