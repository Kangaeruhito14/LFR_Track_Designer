/**
 * A dense mat for one 4 × 8 ft sheet, in the style of university festivals: two overlapping humps,
 * two zigzags, a line that winds in on itself, broken stretches, a stadium, a split diamond.
 */
import type { TrackDocument } from '@/core/document/types';
import { type Corner, Draft } from './draft';
import { ownRules } from './own-rules';

export function gauntlet(): TrackDocument {
  const d = new Draft('Festival gauntlet', 1220, 2440, {
    rules: { profileId: 'general', custom: ownRules('Festival gauntlet', { radiusMm: 18, spacingMm: 40, edgeMm: 50 }) },
  });
  const out: Corner[] = [
    [1080, 195], [100, 195, 55], [100, 340], [235, 340], [325, 405], [235, 475], [315, 535], [235, 590],
    // The small loop, then twice around the big one.
    [235, 1225, 65], [370, 1225, 65], [370, 1065, 65], [70, 1065, 105], [70, 1395, 220], [560, 1395, 260], [560, 875, 255],
    // Out to the left, back, and round the broken arc.
    [60, 875, 92], [60, 690, 92], [740, 690, 418], [740, 1526, 418], [105, 1526, 45], [105, 1920], [165, 1920],
    // Down into the notch and over the hill.
    [260, 2023, 18], [260, 1800, 225], [490, 1702, 45], [535, 1724, 45], [655, 1671, 30], [672, 1768, 26], [742, 1812, 36],
    [748, 2028, 58], [632, 2028, 58], [628, 1815, 88], [400, 1820, 60], [400, 1953, 45], [522, 1970, 52], [522, 2063],
  ];
  d.line('out', out);
  d.line('stadium', [[240, 2063, 68], [585, 2063, 68], [585, 2200, 68], [240, 2200, 68]], true);
  d.line('home', [
    [240, 2131], [110, 2131], [110, 2344], [746, 2344], [746, 2152, 35], [922, 2023, 22], [922, 2331, 163], [1099, 2331], [1099, 1895, 220], [953, 1838], [953, 1588],
  ]);
  d.line('left', [[953, 1588], [799, 1438], [953, 1288]]);
  d.line('right', [[953, 1588], [1112, 1438], [953, 1288]]);
  d.line('teeth', [
    [953, 1288], [953, 967, 24], [1077, 967, 24], [1077, 852], [1015, 790], [984, 811], [1010, 743], [942, 772], [974, 698], [907, 730], [936, 663], [905, 680],
    [848, 624], [905, 562], [936, 584], [910, 510], [978, 545], [945, 474], [1012, 510], [984, 439], [1015, 456], [1080, 395], [1080, 195],
  ]);
  d.line('humpUp', [[360, 195], [404, 92, 50], [654, 92, 50], [710, 195]]);
  d.line('humpDown', [[482, 195], [540, 294, 55], [790, 294, 55], [840, 195]]);

  // The line takes a sharp turn and stops for a moment, just when the sensors have to swing round.
  d.span('gap', 'out', [122, 340], 24);
  d.span('dash', 'out', [505, 921], 170, { dash: { onMm: 26, offMm: 30 } });
  d.span('dash', 'out', [598, 742], 200, { dash: { onMm: 28, offMm: 30 } });
  d.span('dash', 'out', [740, 1100], 205, { dash: { onMm: 28, offMm: 30 } });
  d.span('dash', 'out', [598, 1472], 200, { dash: { onMm: 28, offMm: 30 } });
  d.span('dash', 'out', [105, 1680], 210, { dash: { onMm: 28, offMm: 30 } });

  d.mark('startFinish', 'out', 0, { alongMm: 190, acrossMm: 190, label: undefined });
  // Round the left end of the stadium, the short way.
  d.turn('out', [522, 2063], 'right');
  d.turn('stadium', [240, 2131], 'right', false);
  return d.doc;
}
