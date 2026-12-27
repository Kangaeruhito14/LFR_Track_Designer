import type { RuleProfile } from '../types';

/**
 * Our own starting values, for events that have no rulebook yet.
 *
 * Every number says which published rulebook uses it, so nobody mistakes them for a standard.
 * There is no single standard for line-following tracks.
 */
export const GENERAL: RuleProfile = {
  id: 'general',
  name: 'General suggestions',
  organiser: 'TrackForge',
  edition: 'Not an official rulebook',
  summary: 'Sensible starting values for an event that has no rulebook yet. Copy and change them to write your own.',
  items: [
    { check: 'line-width', status: 'limit', limit: { min: 10, max: 30 }, severity: 'warning', text: 'Published rulebooks use lines between 10 and 25 mm wide.' },
    { check: 'min-radius', status: 'limit', limit: { min: 75 }, severity: 'warning', text: 'Bends of at least 75 mm, as RobotChallenge asks. Robotrace asks for 100 mm.' },
    { check: 'corner-angle', status: 'limit', limit: { min: 30 }, severity: 'warning', text: 'Corners sharper than 30° merge into a black patch near the tip.' },
    { check: 'line-spacing', status: 'limit', limit: { min: 100 }, severity: 'warning', text: 'At least 100 mm between neighbouring lines, so a wide sensor bar sees only one. RobotChallenge asks for 150 mm.' },
    { check: 'edge-distance', status: 'limit', limit: { min: 100 }, severity: 'warning', text: 'At least 100 mm to the edge, so the wheels stay on the mat. RoboCupJunior asks for the same.' },
    { check: 'crossing-angle', status: 'limit', limit: { target: 90, tolerance: 15 }, severity: 'warning', text: 'Lines that cross close to a right angle are the easiest to read.' },
    { check: 'crossing-straight', status: 'limit', limit: { min: 60 }, severity: 'warning', text: 'A little straight line on every side of a crossing lets the robot settle.' },
    { check: 'gap-length', status: 'limit', limit: { max: 200 }, severity: 'warning', text: 'Gaps up to 200 mm, the longest that RoboCupJunior allows.' },
    { check: 'gap-on-straight', status: 'limit', limit: { allowed: false }, severity: 'warning', text: 'Gaps belong on straight line.' },
    { check: 'length', status: 'unspecified', severity: 'info', text: 'Length of the track: no general limit.' },
    { check: 'surface', status: 'manual', severity: 'info', text: 'The mat is flat, matt and free of folds, and the light in the hall is even.' },
  ],
};
