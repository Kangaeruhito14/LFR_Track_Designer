/**
 * Turns the display list into brightness values, without a browser.
 *
 * The test drive reads its sensors from this map, and the tests use it to compare what different
 * exporters draw. Text and photos are left out: they do not belong on the line.
 */
import { luminance } from './color';
import { flattenSegments } from './geometry/path';
import { type Vec, cross, dot, right, sub, unit } from './geometry/vec';
import { type Contour, MITER_LIMIT, type Scene, type ShapeNode, type Stroke } from './scene/nodes';

/** Rows are split this often for smooth edges. Along a row, coverage is exact. */
const SUB = 4;
/** Curves may be off by this much here, mm. A sensor sees a spot of several millimetres. */
const TOLERANCE_MM = 0.05;

export class BrightnessMap {
  readonly data: Float32Array;
  constructor(readonly width: number, readonly height: number, readonly pxPerMm: number, fill: number) {
    this.data = new Float32Array(width * height).fill(fill);
  }

  /** Brightness at a place on the board, 0 to 1, blended between the four nearest pixels. */
  at(xMm: number, yMm: number): number {
    const x = Math.min(Math.max(xMm * this.pxPerMm - 0.5, 0), this.width - 1);
    const y = Math.min(Math.max(yMm * this.pxPerMm - 0.5, 0), this.height - 1);
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(x0 + 1, this.width - 1);
    const y1 = Math.min(y0 + 1, this.height - 1);
    const [fx, fy] = [x - x0, y - y0];
    const { data, width } = this;
    return (data[y0 * width + x0] * (1 - fx) + data[y0 * width + x1] * fx) * (1 - fy)
      + (data[y1 * width + x0] * (1 - fx) + data[y1 * width + x1] * fx) * fy;
  }
}

type Polygon = readonly Vec[];

const areaOf = (p: Polygon): number => p.reduce((sum, a, i) => sum + cross(a, p[(i + 1) % p.length]), 0) / 2;
/** All pieces of a stroke turn the same way round, so that overlaps count as inside. */
const wound = (p: Polygon): Polygon => (areaOf(p) < 0 ? [...p].reverse() : p);

/** The area a stroke covers, as overlapping pieces: one box per straight piece, one wedge per joint. */
export function strokePolygons(contour: Contour, stroke: Stroke): Polygon[] {
  const raw = flattenSegments(contour.segs, TOLERANCE_MM);
  const pts = raw.filter((p, i) => i === 0 || Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y) > 1e-6);
  if (contour.closed && pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 1e-6) pts.pop();
  const n = pts.length;
  if (n < 2) return [];
  const h = stroke.widthMm / 2;
  const count = contour.closed ? n : n - 1;
  const dirs = Array.from({ length: count }, (_, i) => unit(sub(pts[(i + 1) % n], pts[i])));
  const out: Polygon[] = [];
  const off = (p: Vec, normal: Vec, d: number): Vec => ({ x: p.x + normal.x * d, y: p.y + normal.y * d });
  for (let i = 0; i < count; i++) {
    const nrm = right(dirs[i]);
    const [a, b] = [pts[i], pts[(i + 1) % n]];
    out.push(wound([off(a, nrm, h), off(b, nrm, h), off(b, nrm, -h), off(a, nrm, -h)]));
  }
  for (let i = contour.closed ? 0 : 1; i < count; i++) {
    const before = dirs[(i - 1 + count) % count];
    const after = dirs[i];
    const turn = cross(before, after);
    const straight = dot(before, after);
    if (Math.abs(turn) < 1e-9 && straight > 0) continue;
    const p = pts[i];
    // The open wedge lies on the outside of the turn.
    const side = turn > 0 ? -h : h;
    const a = off(p, right(before), side);
    const b = off(p, right(after), side);
    if (stroke.join === 'round') {
      const from = Math.atan2(a.y - p.y, a.x - p.x);
      let sweep = Math.atan2(b.y - p.y, b.x - p.x) - from;
      sweep = Math.atan2(Math.sin(sweep), Math.cos(sweep));
      const steps = Math.max(1, Math.ceil(Math.abs(sweep) / 0.2));
      out.push(wound([p, ...Array.from({ length: steps + 1 }, (_, k) => {
        const t = from + (sweep * k) / steps;
        return { x: p.x + Math.cos(t) * h, y: p.y + Math.sin(t) * h };
      })]));
      continue;
    }
    // cos of half the change of direction; its inverse is the miter length over the line width.
    const c = Math.sqrt(Math.max(0, (1 + straight) / 2));
    if (c > 1 / MITER_LIMIT) {
      const m = unit({ x: a.x + b.x - 2 * p.x, y: a.y + b.y - 2 * p.y });
      out.push(wound([p, a, { x: p.x + (m.x * h) / c, y: p.y + (m.y * h) / c }, b]));
    } else out.push(wound([p, a, b]));
  }
  return out;
}

export const fillPolygon = (contour: Contour): Polygon => wound(flattenSegments(contour.segs, TOLERANCE_MM));

/**
 * Calls `row` for every pixel row that the polygons touch, with the covered share of each pixel.
 * Inside means a winding number other than zero.
 */
export function scan(polygons: readonly Polygon[], width: number, height: number, pxPerMm: number,
  row: (y: number, x0: number, x1: number, cover: Float32Array) => void): void {
  interface Edge { top: number; bottom: number; x: number; slope: number; dir: number }
  const edges: Edge[] = [];
  const k = pxPerMm * SUB;
  for (const p of polygons) {
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      if (a.y === b.y) continue;
      const [u, v, dir] = a.y < b.y ? [a, b, 1] : [b, a, -1];
      // Sub-rows are sampled at their middle.
      const top = Math.max(0, Math.ceil(u.y * k - 0.5));
      const bottom = Math.min(height * SUB - 1, Math.ceil(v.y * k - 0.5) - 1);
      if (bottom < top) continue;
      const slope = ((v.x - u.x) * pxPerMm) / ((v.y - u.y) * k);
      edges.push({ top, bottom, x: u.x * pxPerMm + (top + 0.5 - u.y * k) * slope, slope, dir });
    }
  }
  if (edges.length === 0) return;
  edges.sort((a, b) => a.top - b.top);
  const cover = new Float32Array(width + 1);
  let active: Edge[] = [];
  let next = 0;
  let sub = edges[0].top;
  let [lo, hi] = [width, -1];
  const flush = (y: number) => {
    if (hi >= lo) {
      row(y, lo, hi, cover);
      cover.fill(0, lo, hi + 1);
    }
    [lo, hi] = [width, -1];
  };
  while (next < edges.length || active.length > 0) {
    if (active.length === 0) {
      const jump = edges[next].top;
      if (Math.floor(jump / SUB) !== Math.floor(sub / SUB)) flush(Math.floor(sub / SUB));
      sub = Math.max(sub, jump);
    }
    while (next < edges.length && edges[next].top <= sub) active.push(edges[next++]);
    active.sort((a, b) => a.x - b.x);
    let winding = 0;
    for (let i = 0; i < active.length; i++) {
      const from = active[i].x;
      winding += active[i].dir;
      if (winding === 0 || i === active.length - 1) continue;
      const a = Math.min(Math.max(from, 0), width);
      const b = Math.min(Math.max(active[i + 1].x, 0), width);
      if (b <= a) continue;
      const [ia, ib] = [Math.floor(a), Math.min(Math.floor(b), width - 1)];
      if (ia >= width) continue;
      if (ia === ib) cover[ia] += (b - a) / SUB;
      else {
        cover[ia] += (ia + 1 - a) / SUB;
        for (let x = ia + 1; x < ib; x++) cover[x] += 1 / SUB;
        cover[ib] += (b - ib) / SUB;
      }
      lo = Math.min(lo, ia);
      hi = Math.max(hi, ib);
    }
    for (const e of active) e.x += e.slope;
    active = active.filter((e) => e.bottom > sub);
    if (Math.floor((sub + 1) / SUB) !== Math.floor(sub / SUB)) flush(Math.floor(sub / SUB));
    sub++;
  }
  flush(Math.floor((sub - 1) / SUB));
}

/** Paints the shapes of a scene. `pxPerMm` of 0.5 gives one value for every 2 mm. */
export function brightnessOf(scene: Scene, pxPerMm: number): BrightnessMap {
  const width = Math.max(1, Math.ceil(scene.widthMm * pxPerMm));
  const height = Math.max(1, Math.ceil(scene.heightMm * pxPerMm));
  const map = new BrightnessMap(width, height, pxPerMm, luminance(scene.background));

  const paint = (polygons: readonly Polygon[], color: string, opacity: number, mask?: Float32Array): void => {
    const value = luminance(color);
    scan(polygons, width, height, pxPerMm, (y, x0, x1, cover) => {
      for (let x = x0; x <= x1; x++) {
        const share = Math.min(1, cover[x]) * opacity * (mask ? mask[y * width + x] : 1);
        const i = y * width + x;
        map.data[i] += (value - map.data[i]) * share;
      }
    });
  };
  const shape = (node: ShapeNode, mask?: Float32Array): void => {
    const opacity = node.opacity ?? 1;
    if (node.fill) paint(node.contours.map(fillPolygon), node.fill, opacity, mask);
    const { stroke } = node;
    if (stroke) paint(node.contours.flatMap((c) => strokePolygons(c, stroke)), stroke.color, opacity, mask);
  };

  for (const node of scene.nodes) {
    if (node.kind === 'shape') shape(node);
    else if (node.kind === 'clip') {
      const mask = new Float32Array(width * height);
      scan([fillPolygon(node.outline)], width, height, pxPerMm, (y, x0, x1, cover) => {
        for (let x = x0; x <= x1; x++) mask[y * width + x] = Math.min(1, cover[x]);
      });
      for (const child of node.children) shape(child, mask);
    }
  }
  return map;
}
