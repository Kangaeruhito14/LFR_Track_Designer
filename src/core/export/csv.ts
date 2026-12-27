/** The route as a table, for robots that are programmed with a map of the track. */
import { courseOf } from '../analysis/course';
import type { TrackDocument } from '../document/types';
import { toDeg } from '../geometry/vec';
import { trimNumber } from '../units';

/** Distance, position, heading and curvature every few millimetres. Null when there is no route. */
export function exportCsv(doc: TrackDocument, stepMm = 10): string | null {
  const course = courseOf(doc, undefined, stepMm);
  if (course.length < 2) return null;
  const rows = course.map((c) => [
    trimNumber(c.s, 2), trimNumber(c.point.x, 2), trimNumber(c.point.y, 2), trimNumber(toDeg(Math.atan2(c.heading.y, c.heading.x)), 2),
    trimNumber(c.curvature * 1000, 4), c.corner === undefined ? '' : trimNumber(toDeg(c.corner), 1),
  ].join(','));
  return `${['distance_mm,x_mm,y_mm,heading_deg,curvature_per_m,corner_deg', ...rows].join('\r\n')}\r\n`;
}
