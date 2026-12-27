/** Reads the `d` attribute of an SVG path, including every shorthand that drawing programs use. */
import { type Segment, arc, arcToCubics, cubic, line, segEnd } from '../geometry/segment';
import { type Vec, add, angleOf, dist, lerp, sub, toRad } from '../geometry/vec';
import type { Contour } from '../scene/nodes';
import { applyAffine } from './affine';

const NUMBER = /[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/y;
/** The two flags of an arc may be written without anything between them. */
const FLAG = /[\s,]*([01])/y;
const COMMAND = /[\s,]*([MmLlHhVvCcSsQqTtAaZz])/y;

/** The arc between two points, from the way SVG describes it. Ellipses become free curves. */
export function svgArc(a: Vec, rx: number, ry: number, turnDeg: number, large: boolean, clockwise: boolean, b: Vec): Segment[] {
  [rx, ry] = [Math.abs(rx), Math.abs(ry)];
  if (dist(a, b) < 1e-9) return [];
  if (rx < 1e-9 || ry < 1e-9) return [line(a, b)];
  const phi = toRad(turnDeg);
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  // Seen in the ellipse's own axes, with both radii shrunk to 1, this is a plain circle problem.
  const flat = (p: Vec): Vec => ({ x: (cos * p.x + sin * p.y) / rx, y: (-sin * p.x + cos * p.y) / ry });
  const [p, q] = [flat(a), flat(b)];
  const half = dist(p, q) / 2;
  const grow = Math.max(1, half);
  const [r1, r2] = [rx * grow, ry * grow];
  const [u, v] = [{ x: p.x / grow, y: p.y / grow }, { x: q.x / grow, y: q.y / grow }];
  const h = half / grow;
  const off = Math.sqrt(Math.max(0, 1 - h * h)) * (large === clockwise ? -1 : 1);
  const m = lerp(u, v, 0.5);
  const c = h < 1e-12 ? m : { x: m.x - ((v.y - u.y) / (2 * h)) * off, y: m.y + ((v.x - u.x) / (2 * h)) * off };
  const start = angleOf(sub(u, c));
  let sweep = angleOf(sub(v, c)) - start;
  if (clockwise && sweep < 0) sweep += 2 * Math.PI;
  if (!clockwise && sweep > 0) sweep -= 2 * Math.PI;
  const centre = { x: cos * c.x * r1 - sin * c.y * r2, y: sin * c.x * r1 + cos * c.y * r2 };
  if (Math.abs(r1 - r2) < 1e-6 * r1) return [arc(centre, r1, start + phi, sweep)];
  const back = [cos * r1, sin * r1, -sin * r2, cos * r2, centre.x, centre.y] as const;
  const f = (w: Vec) => applyAffine(back, w);
  return arcToCubics(arc({ x: 0, y: 0 }, 1, start, sweep)).map((s) => cubic(f(s.a), f(s.c1), f(s.c2), f(s.b)));
}

/** Everything up to the first mistake, as SVG asks for. */
export function parsePathData(d: string): Contour[] {
  const out: Contour[] = [];
  let at = 0;
  let segs: Segment[] = [];
  let start: Vec = { x: 0, y: 0 };
  let here: Vec = start;
  /** Last control point, for the commands that continue smoothly. */
  let handle: Vec | null = null;
  let previous = '';

  const read = (pattern: RegExp): string | null => {
    pattern.lastIndex = at;
    const m = pattern.exec(d);
    if (!m) return null;
    at = pattern.lastIndex;
    return m[1];
  };
  const numbers = (count: number): number[] | null => {
    const values: number[] = [];
    for (let i = 0; i < count; i++) {
      const v = read(NUMBER);
      if (v === null) return null;
      values.push(Number(v));
    }
    return values.every(Number.isFinite) ? values : null;
  };
  const flush = (closed: boolean) => {
    if (segs.length > 0) out.push({ segs, closed });
    segs = [];
  };

  for (;;) {
    let command: string | null = read(COMMAND);
    if (command === null) break;
    let first = true;
    for (;;) {
      const kind: string = command.toUpperCase();
      if (kind === 'Z') {
        if (dist(here, start) > 1e-6) segs.push(line(here, start));
        flush(true);
        here = start;
        previous = 'Z';
        break;
      }
      const before = at;
      const relative: boolean = command !== kind;
      const p = (x: number, y: number): Vec => (relative ? { x: here.x + x, y: here.y + y } : { x, y });
      let next: Segment[] = [];
      let to: Vec | null = null;
      let control: Vec | null = null;
      if (kind === 'A') {
        const v = numbers(3);
        const large = v && read(FLAG);
        const turn = large && read(FLAG);
        const e = turn && numbers(2);
        if (v && e) {
          to = p(e[0], e[1]);
          next = svgArc(here, v[0], v[1], v[2], large === '1', turn === '1', to);
        }
      } else {
        const v = numbers({ M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2 }[kind] ?? 0);
        if (v) {
          const mirrored = (kinds: string): Vec => (handle && kinds.includes(previous) ? add(here, sub(here, handle)) : here);
          if (kind === 'H') to = { x: relative ? here.x + v[0] : v[0], y: here.y };
          else if (kind === 'V') to = { x: here.x, y: relative ? here.y + v[0] : v[0] };
          else to = p(v[v.length - 2], v[v.length - 1]);
          if (kind === 'M') {
            flush(false);
            start = to;
          } else if (kind === 'C' || kind === 'S') {
            const c1 = kind === 'C' ? p(v[0], v[1]) : mirrored('CS');
            control = kind === 'C' ? p(v[2], v[3]) : p(v[0], v[1]);
            next = [cubic(here, c1, control, to)];
          } else if (kind === 'Q' || kind === 'T') {
            control = kind === 'Q' ? p(v[0], v[1]) : mirrored('QT');
            next = [cubic(here, lerp(here, control, 2 / 3), lerp(to, control, 2 / 3), to)];
          } else if (dist(here, to) > 1e-9) next = [line(here, to)];
        }
      }
      if (!to) {
        // No more numbers for this command. That is only a mistake when it had none at all.
        at = before;
        if (first) {
          flush(false);
          return out;
        }
        break;
      }
      segs.push(...next);
      here = next.length > 0 ? segEnd(next[next.length - 1]) : to;
      handle = control;
      previous = kind;
      first = false;
      // More points after a move are lines.
      if (kind === 'M') command = relative ? 'l' : 'L';
    }
  }
  flush(false);
  return out;
}
