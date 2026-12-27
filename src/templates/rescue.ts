/**
 * Practice for RoboCupJunior Rescue Line, laid out on 300 mm tiles: a green marker that sends the
 * robot right, a gap, a speed bump, an obstacle, square corners and the red goal strip.
 */
import type { TrackDocument } from '@/core/document/types';
import { Draft } from './draft';

export function rescue(): TrackDocument {
  const d = new Draft('Rescue line drill', 2400, 1800, { rules: { profileId: 'rcj-rescue-line-2026' } });
  d.line('run', [
    [150, 1650], [1050, 1650, 150], [1050, 450, 150], [450, 450, 150], [450, 1050, 150], [1650, 1050, 150], [1650, 1650, 150], [2250, 1650, 150],
    [2250, 450], [1950, 450], [1950, 750], [1650, 750], [1650, 450], [1350, 450],
  ]);
  d.mark('start', 'run', 0, { alongMm: 25, acrossMm: 150 });
  d.mark('finish', 'run', [1350, 450], { alongMm: 25, acrossMm: 300, color: '#e02020', label: 'GOAL' });
  d.mark('turn', 'run', [1050, 1072.5]);
  d.turn('run', [1050, 1051], 'right');
  d.span('gap', 'run', [2250, 1200], 150);
  d.prop('bump', 'run', [1350, 1050]);
  d.prop('obstacle', 'run', [1650, 1350]);
  return d.doc;
}
