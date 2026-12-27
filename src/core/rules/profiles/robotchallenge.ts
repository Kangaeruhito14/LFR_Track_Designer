import type { RuleItem, RuleProfile } from '../types';

const common = (section: string): RuleItem[] => [
  { check: 'field-long', status: 'limit', limit: { target: 4500 }, severity: 'error', clause: `${section} A`, text: 'The mat is 4.5 m long.' },
  { check: 'field-short', status: 'limit', limit: { target: 2800 }, severity: 'error', clause: `${section} A`, text: 'The mat is 2.8 m wide.' },
  { check: 'line-width', status: 'limit', limit: { target: 15 }, severity: 'error', clause: `${section} B`, text: 'The black line is 15 mm wide.' },
  { check: 'start-is-finish', status: 'limit', limit: { allowed: true }, severity: 'error', clause: `${section} C`, text: 'The start area and the finish area are the same zone.' },
  { check: 'closed-track', status: 'limit', limit: { allowed: true }, severity: 'error', clause: `${section} C`, text: 'The robot completes one full lap.' },
  { check: 'crossings', status: 'limit', limit: { allowed: false }, severity: 'error', clause: `${section} D.a`, text: 'There are no crossing lines.' },
  { check: 'line-spacing', status: 'limit', limit: { min: 150 }, severity: 'error', clause: `${section} D.b`, text: 'Neighbouring parallel lines are at least 150 mm apart, middle to middle.' },
  { check: 'edge-distance-centre', status: 'limit', limit: { min: 150 }, severity: 'error', clause: `${section} D.c`, text: 'The middle of the line is at least 150 mm from the edge of the field.' },
  { check: 'min-radius', status: 'limit', limit: { min: 75 }, severity: 'error', clause: `${section} D.d`, text: 'Arcs have a radius of at least 75 mm.' },
  { check: 'corner-angle', status: 'limit', limit: { min: 90 }, severity: 'error', clause: `${section} D.e`, text: 'Corners of 90° or more may exist.' },
];

const base = {
  organiser: 'RobotChallenge, China',
  edition: 'Revised 15 September 2025',
  sourceUrl: 'https://www.robotchallenge.org.cn/doc/en/RC-LineFollower.pdf',
  readOn: '2026-12-27',
  board: { widthMm: 4500, heightMm: 2800, lineMm: 15 },
};

export const ROBOTCHALLENGE: RuleProfile = {
  ...base,
  id: 'robotchallenge-2025',
  name: 'RobotChallenge Line Follower',
  summary: 'One closed lap on a 2.8 × 4.5 m white mat with a 15 mm black line and no crossings.',
  items: common('2.2.4'),
};

export const ROBOTCHALLENGE_ENHANCED: RuleProfile = {
  ...base,
  id: 'robotchallenge-enhanced-2025',
  name: 'RobotChallenge Line Follower Enhanced',
  summary: 'The same mat with a gap, an obstacle and a seesaw.',
  items: [
    ...common('3.2.4'),
    { check: 'gap-length', status: 'limit', limit: { target: 100 }, severity: 'error', clause: '3.4.1', text: 'The gap is 100 mm long.' },
    { check: 'gap-on-straight', status: 'limit', limit: { allowed: false }, severity: 'error', clause: '3.4.1', text: 'The gap is not on a curve, and the line goes on straight after it.' },
    { check: 'obstacle-size', status: 'manual', severity: 'warning', clause: '3.4.2', text: 'The obstacle is about 250 × 120 × 65 mm.' },
    { check: 'seesaw-length', status: 'limit', limit: { min: 500 }, severity: 'error', clause: '3.4.3 B', text: 'The seesaw is at least 500 mm long.' },
    { check: 'seesaw-height', status: 'limit', limit: { max: 120 }, severity: 'error', clause: '3.4.3 C', text: 'The highest point of the axle is less than 120 mm above the ground.' },
  ],
};
