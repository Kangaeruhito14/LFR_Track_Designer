/**
 * An open run from a start box to an end box: a long straight, S-bends, a stretch of light line on
 * a dark block, a valley and a peak with a broken line between them, and three crossings to finish.
 */
import type { TrackDocument } from '@/core/document/types';
import { Draft } from './draft';
import { ownRules } from './own-rules';

export function valley(): TrackDocument {
  const d = new Draft('Valley run', 2400, 2300, { rules: { profileId: 'general', custom: ownRules('Valley run', { radiusMm: 60 }) } });
  d.line('run', [
    [2160, 2090], [130, 2090, 195], [130, 1630, 115], [365, 1630, 105], [365, 1845, 105], [635, 1845, 135], [635, 1565, 135], [420, 1565, 60],
    // Through the dark block, and up the left edge.
    [420, 1160], [130, 870], [130, 620], [375, 375], [375, 110, 160], [735, 110, 125], [735, 245], [375, 605], [375, 865, 138], [655, 865, 138], [655, 495, 90],
    // Down into the valley, up to the peak.
    [855, 495], [1100, 740], [1590, 250], [1825, 495], [2065, 495, 90], [2065, 980, 118], [1825, 980, 118], [1825, 605, 230],
    [1350, 605, 232], [1350, 1095, 215], [1705, 1105, 95], [1705, 1845, 120], [1460, 1845, 120], [1460, 1105, 325],
    // Round the outside, then inside itself and out across three lines.
    [740, 1105, 360], [740, 1845, 350], [1220, 1845, 110], [1220, 1350, 112], [985, 1350, 117], [985, 1590, 117], [1825, 1590], [1935, 1480], [2160, 1480],
  ]);
  d.span('invert', 'run', [400, 1140], 370, { bandMm: 235 });
  d.span('gap', 'run', [1262, 578], 38);
  d.span('gap', 'run', [1322, 518], 38);
  d.mark('start', 'run', 0, { alongMm: 220, acrossMm: 220 });
  d.mark('finish', 'run', [2160, 1480], { alongMm: 220, acrossMm: 220, label: 'END' });
  return d.doc;
}
