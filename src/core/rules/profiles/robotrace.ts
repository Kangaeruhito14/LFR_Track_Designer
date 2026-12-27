import type { RuleProfile } from '../types';

export const ROBOTRACE: RuleProfile = {
  id: 'robotrace-ntf',
  name: 'Robotrace',
  organiser: 'New Technology Foundation, Japan',
  edition: 'English rules, page headed "Micromouse 2019"',
  sourceUrl: 'https://ntf.or.jp/mouse/rule/kitei_trace-EN.html',
  readOn: '2026-12-27',
  summary: 'White line on black, made only of straights and arcs, with markers beside the line at every change of bend.',
  board: { widthMm: 3600, heightMm: 1800, lineMm: 19, dark: true },
  items: [
    { check: 'length', status: 'limit', limit: { max: 60000 }, severity: 'error', clause: '2-1', text: 'The course is at most 60 m long.' },
    { check: 'line-width', status: 'limit', limit: { target: 19 }, severity: 'error', clause: '2-1', text: 'The line is 19 mm wide. The rules give no tolerance.' },
    { check: 'colours', status: 'manual', severity: 'warning', clause: '2-1', text: 'White line on a black surface.' },
    { check: 'crossings', status: 'limit', limit: { allowed: true }, severity: 'info', clause: '2-2', text: 'The line may cross itself.' },
    { check: 'min-radius', status: 'limit', limit: { min: 100 }, severity: 'error', clause: '2-3', text: 'Arcs have a radius of at least 100 mm.' },
    { check: 'curvature-change', status: 'limit', limit: { min: 100 }, severity: 'error', clause: '2-3', text: 'Places where the bend changes are more than 100 mm apart.' },
    { check: 'crossing-angle', status: 'limit', limit: { target: 90, tolerance: 5 }, severity: 'error', clause: '2-4', text: 'Lines cross at 90° ± 5°.' },
    { check: 'crossing-straight', status: 'limit', limit: { min: 250 }, severity: 'error', clause: '2-4', text: 'The line is straight for 250 mm before and after a crossing.' },
    { check: 'finish-to-start', status: 'limit', limit: { target: 1000 }, severity: 'error', clause: '2-5', text: 'The goal line is 1 m behind the start line.' },
    { check: 'start-straight', status: 'limit', limit: { min: 250 }, severity: 'error', clause: '2-7', text: 'The line is straight for at least 250 mm before and after the start line and the goal line.' },
    { check: 'start-area', status: 'manual', severity: 'warning', clause: '2-6', text: 'The start and goal area reaches 200 mm to both sides of the line. The gates are 400 mm wide and 250 mm high.' },
    { check: 'corner-markers', status: 'limit', severity: 'error', clause: '2-8', text: 'A marker stands on the left of the line at every change of bend.' },
    { check: 'slope', status: 'manual', severity: 'info', clause: '2-9', text: 'The surface can slope by about 5°.' },
    { check: 'line-spacing', status: 'unspecified', severity: 'info', text: 'Distance between neighbouring lines.' },
    { check: 'edge-distance', status: 'unspecified', severity: 'info', text: 'Distance to the edge of the course.' },
  ],
};
