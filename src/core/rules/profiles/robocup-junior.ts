import type { RuleProfile } from '../types';

/** All sizes in this rulebook may differ by 10 % (3.11.5), which is worked into the limits below. */
export const RCJ_LINE: RuleProfile = {
  id: 'rcj-rescue-line-2026',
  name: 'RoboCupJunior Rescue Line',
  organiser: 'RoboCupJunior',
  edition: '2026, last updated 29 March 2026',
  sourceUrl: 'https://junior.robocup.org/wp-content/uploads/2026/02/RCJRescueLine2026-final.pdf',
  readOn: '2026-12-27',
  summary: 'Tiles of 300 × 300 mm with gaps, green turn markers, obstacles, ramps and seesaws. Sizes may differ by 10 %, and the limits here include that.',
  board: { widthMm: 2400, heightMm: 1800, lineMm: 20 },
  items: [
    { check: 'line-width', status: 'limit', limit: { min: 9, max: 22 }, severity: 'error', clause: '3.3.1', text: 'The black line is 10 to 20 mm wide.' },
    { check: 'gap-length', status: 'limit', limit: { max: 220 }, severity: 'error', clause: '3.3.2', text: 'A gap is at most 200 mm long.' },
    { check: 'gap-on-straight', status: 'limit', limit: { allowed: false }, severity: 'error', clause: '3.3.2', text: 'Gaps are only on straight parts.' },
    { check: 'gap-before', status: 'limit', limit: { min: 45 }, severity: 'error', clause: '3.3.2', text: 'At least 50 mm of straight line comes before each gap.' },
    { check: 'edge-distance', status: 'limit', limit: { min: 90 }, severity: 'error', clause: '3.3.4', text: 'The line is at least 100 mm away from the edge of the field.' },
    { check: 'finish-along', status: 'limit', limit: { target: 25, tolerance: 2.5 }, severity: 'error', clause: '3.3.5', text: 'The goal is a red strip, 25 mm along the line.' },
    { check: 'finish-across', status: 'limit', limit: { target: 300, tolerance: 30 }, severity: 'error', clause: '3.3.5', text: 'The goal strip is 300 mm across the line.' },
    { check: 'turn-marker-size', status: 'limit', limit: { target: 25, tolerance: 2.5 }, severity: 'error', clause: '3.6.2', text: 'Turn markers are green squares of 25 × 25 mm.' },
    { check: 'junction-angle', status: 'limit', limit: { target: 90, tolerance: 9 }, severity: 'error', clause: '3.6.5', text: 'Intersections are perpendicular and have three or four branches.' },
    { check: 'bridge-height', status: 'limit', limit: { min: 225 }, severity: 'error', clause: '3.2.3', text: 'There is at least 250 mm of room under a bridge.' },
    { check: 'bump-height', status: 'limit', limit: { max: 11 }, severity: 'error', clause: '3.5.1', text: 'Speed bumps are at most 10 mm high.' },
    { check: 'obstacle-height', status: 'limit', limit: { min: 135 }, severity: 'error', clause: '3.5.4', text: 'Obstacles are at least 150 mm high.' },
    { check: 'obstacle-edge', status: 'limit', limit: { min: 225 }, severity: 'error', clause: '3.5.7', text: 'Obstacles are at least 250 mm from the edge of the field.' },
    { check: 'seesaw-angle', status: 'limit', limit: { max: 20 }, severity: 'error', clause: '3.8.2', text: 'A seesaw tilts by less than 20°.' },
    { check: 'tiles', status: 'manual', severity: 'warning', clause: '3.1', text: 'The field is built from 300 × 300 mm tiles, at least 8 of them besides start and goal.' },
    { check: 'marker-place', status: 'manual', severity: 'warning', clause: '3.6.6', text: 'Turn markers sit just before the intersection. Two markers mean a dead end.' },
    { check: 'ramps', status: 'manual', severity: 'warning', clause: '3.7.2', text: 'Ramps rise by no more than 25°.' },
    { check: 'evacuation', status: 'manual', severity: 'warning', clause: '3.9', text: 'The evacuation zone is 1200 × 900 mm, with a silver strip at its entrance and a black strip at its exit.' },
    { check: 'min-radius', status: 'unspecified', severity: 'info', text: 'Smallest bend radius.' },
  ],
};
