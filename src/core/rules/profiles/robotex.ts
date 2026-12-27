import type { RuleItem, RuleProfile } from '../types';

const LINE_ITEMS = (clauses: { radius: string; space: string; cross: string }): RuleItem[] => [
  { check: 'min-radius', status: 'limit', limit: { min: 0 }, severity: 'info', clause: clauses.radius, text: 'The smallest turning radius is 0, so sharp corners are allowed.' },
  { check: 'free-space', status: 'limit', limit: { min: 250 }, severity: 'error', clause: clauses.space, text: 'There is 250 mm of free space on both sides of the line, except at crossings.' },
  { check: 'edge-distance', status: 'limit', limit: { min: 250 }, severity: 'warning', clause: clauses.space, text: 'We apply the 250 mm of free space to the edge of the field as well.' },
  { check: 'crossing-angle', status: 'limit', limit: { target: 90, tolerance: 1 }, severity: 'error', clause: clauses.cross, text: 'Lines cross at a right angle. The rules give no tolerance; we allow 1°.' },
  { check: 'crossing-run', status: 'limit', limit: { min: 200 }, severity: 'error', clause: clauses.cross, text: 'Crossing lines are perpendicular for at least 200 mm.' },
];

export const ROBOTEX_LINE: RuleProfile = {
  id: 'robotex-line-2026',
  name: 'Robotex Line Following',
  organiser: 'Robotex International',
  edition: 'Revision of 8 February 2026',
  sourceUrl: 'https://robotex.international/wp-content/uploads/2026/02/Line-following-ENG-1.pdf',
  readOn: '2026-12-27',
  board: { widthMm: 3000, heightMm: 2000, lineMm: 15 },
  summary: 'A 15 mm black line on white with generous space around it. The LEGO class uses a 20 mm line: copy these rules and change the width.',
  items: [
    { check: 'field-area', status: 'limit', limit: { min: 3, max: 100 }, severity: 'error', clause: '5.1', text: 'The field is 3 to 100 m² large.' },
    { check: 'line-width', status: 'limit', limit: { target: 15 }, severity: 'error', clause: '5.3', text: 'The black line is 15 mm wide, or 20 mm in the LEGO class.' },
    ...LINE_ITEMS({ radius: '5.4', space: '5.5', cross: '5.6' }),
    { check: 'start-marks', status: 'manual', severity: 'warning', clause: '5.7', text: 'Start and finish lines are marked separately. On a closed track they can be the same.' },
  ],
};

export const ROBOTEX_ENHANCED: RuleProfile = {
  id: 'robotex-enhanced-2026',
  name: 'Robotex Line Following Enhanced',
  organiser: 'Robotex International',
  edition: 'Revision of 8 February 2026',
  sourceUrl: 'https://robotex.international/wp-content/uploads/2026/02/Line-Following-Enhanced-ENG-1.pdf',
  readOn: '2026-12-27',
  board: { widthMm: 3000, heightMm: 2000, lineMm: 15 },
  summary: 'Line following with breaks, obstacles, a swing, a mountain, wide and narrow line, road splits and a speed limit zone.',
  items: [
    { check: 'line-width', status: 'limit', limit: { target: 15 }, severity: 'error', clause: '4', text: 'The black line is 15 mm wide.' },
    ...LINE_ITEMS({ radius: '4.5', space: '4.6', cross: '4.7' }),
    { check: 'corner-angle', status: 'limit', limit: { min: 90 }, severity: 'error', clause: '4.4', text: 'The line turns by at most 90°.' },
    { check: 'gap-length', status: 'limit', limit: { max: 100 }, severity: 'error', clause: '7.1', text: 'A break in the line is at most 100 mm long.' },
    { check: 'gap-to-curve', status: 'limit', limit: { min: 100 }, severity: 'error', clause: '7.1', text: 'At least 100 mm of unbroken line comes before a bend.' },
    { check: 'gap-spacing', status: 'limit', limit: { min: 20 }, severity: 'error', clause: '7.1', text: 'At least 20 mm of line is left between two breaks.' },
    { check: 'obstacle-longest', status: 'limit', limit: { max: 250 }, severity: 'error', clause: '7.2', text: 'Obstacles are at most 250 × 150 × 100 mm.' },
    { check: 'obstacle-middle', status: 'limit', limit: { max: 150 }, severity: 'error', clause: '7.2', text: 'Obstacles are at most 250 × 150 × 100 mm.' },
    { check: 'obstacle-shortest', status: 'limit', limit: { max: 100 }, severity: 'error', clause: '7.2', text: 'Obstacles are at most 250 × 150 × 100 mm.' },
    { check: 'after-obstacle', status: 'limit', limit: { min: 200 }, severity: 'error', clause: '7.2', text: 'At least 200 mm of straight line follows an obstacle.' },
    { check: 'seesaw-length', status: 'limit', limit: { min: 500 }, severity: 'error', clause: '7.3', text: 'The swing is at least 500 mm long.' },
    { check: 'seesaw-width', status: 'limit', limit: { min: 300 }, severity: 'error', clause: '7.3', text: 'The swing is at least 300 mm wide.' },
    { check: 'seesaw-height', status: 'limit', limit: { max: 80 }, severity: 'error', clause: '7.3', text: 'The axle of the swing is at most 80 mm above the field.' },
    { check: 'after-seesaw', status: 'limit', limit: { min: 200 }, severity: 'error', clause: '7.3', text: 'At least 200 mm of straight line follows the swing.' },
    { check: 'ramp-height', status: 'limit', limit: { max: 150 }, severity: 'error', clause: '7.4', text: 'The mountain is at most 150 mm high.' },
    { check: 'ramp-arm', status: 'limit', limit: { min: 300 }, severity: 'error', clause: '7.4', text: 'Each side of the mountain is at least 300 mm long.' },
    { check: 'ramp-width', status: 'limit', limit: { min: 300 }, severity: 'error', clause: '7.4', text: 'The mountain is at least 300 mm wide.' },
    { check: 'after-ramp', status: 'limit', limit: { min: 200 }, severity: 'error', clause: '7.4', text: 'At least 200 mm of straight line follows the mountain.' },
    { check: 'width-range', status: 'limit', limit: { min: 5, max: 30 }, severity: 'error', clause: '7.5', text: 'Wide and narrow stretches are 5 to 30 mm wide.' },
    { check: 'width-stretch', status: 'limit', limit: { min: 100, max: 500 }, severity: 'error', clause: '7.5', text: 'A wide or narrow stretch is 100 to 500 mm long.' },
    { check: 'split-angle', status: 'limit', limit: { min: 30, max: 60 }, severity: 'error', clause: '7.6', text: 'The road splits at an angle of 30° to 60°.' },
    { check: 'split-marker', status: 'manual', severity: 'warning', clause: '7.6', text: 'A black 15 × 30 mm mark, 15 mm from the line and at least 100 mm before the split, stands on the side of the shorter way.' },
    { check: 'speed-zone', status: 'manual', severity: 'warning', clause: '7.7', text: 'The speed limit zone starts after two 15 × 60 mm marks, 15 mm from the line, with at least 250 mm of straight line before them.' },
  ],
};
