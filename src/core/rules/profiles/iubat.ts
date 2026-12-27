import type { RuleProfile } from '../types';

export const IUBAT: RuleProfile = {
  id: 'iubat-technocrats-2024',
  name: 'Technocrats Line Follower',
  organiser: 'IUBAT, Dhaka',
  edition: 'Technocrats V.2, 2024',
  sourceUrl: 'https://iiec.iubat.edu/assets/Rulebookv2/LineFollower.pdf',
  readOn: '2026-12-27',
  summary: 'A typical Bangladeshi university event: few fixed sizes, and most details announced on the day.',
  board: { widthMm: 2440, heightMm: 1220, lineMm: 25 },
  items: [
    { check: 'line-width', status: 'limit', limit: { max: 25 }, severity: 'error', text: 'The line is at most 25 mm wide.' },
    { check: 'gaps', status: 'limit', limit: { allowed: true }, severity: 'info', text: 'There may be gaps, dotted line and bridges.' },
    { check: 'colours', status: 'manual', severity: 'warning', text: 'Black line on white, or white line on black.' },
    { check: 'caves', status: 'manual', severity: 'warning', text: 'There are no caves on the track.' },
    { check: 'checkpoints', status: 'manual', severity: 'warning', text: 'The track has checkpoints. A robot that loses the line starts again from the last one.' },
    { check: 'length', status: 'unspecified', severity: 'info', text: 'The size of the track is decided later.' },
    { check: 'min-radius', status: 'unspecified', severity: 'info', text: 'Smallest bend radius.' },
    { check: 'line-spacing', status: 'unspecified', severity: 'info', text: 'Distance between neighbouring lines.' },
  ],
};
