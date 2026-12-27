/**
 * A uniform grid over the straight pieces of a flattened path.
 *
 * Finding where lines meet means comparing every piece with every other. The grid keeps that to the
 * pieces that are actually near each other, so a large track is still checked in milliseconds.
 */
import type { Polyline } from './path';
import type { Vec } from './vec';

export class SegmentGrid {
  private readonly cells = new Map<number, number[]>();
  readonly count: number;

  constructor(private readonly points: readonly Vec[], readonly cell: number) {
    this.count = Math.max(0, points.length - 1);
    for (let i = 0; i < this.count; i++) this.insert(i);
  }

  private key(cx: number, cy: number): number {
    // Boards are far smaller than this range, so two cells never share a key.
    return (cx + 32768) * 65536 + (cy + 32768);
  }

  private forCells(a: Vec, b: Vec, pad: number, visit: (key: number) => void): void {
    const { cell } = this;
    const x0 = Math.floor((Math.min(a.x, b.x) - pad) / cell);
    const x1 = Math.floor((Math.max(a.x, b.x) + pad) / cell);
    const dx = b.x - a.x;
    for (let cx = x0; cx <= x1; cx++) {
      // The stretch of the piece inside this column decides which rows it can touch.
      let yLo = Math.min(a.y, b.y);
      let yHi = Math.max(a.y, b.y);
      if (Math.abs(dx) > 1e-9) {
        const t0 = ((cx * cell - pad) - a.x) / dx;
        const t1 = (((cx + 1) * cell + pad) - a.x) / dx;
        const lo = Math.max(0, Math.min(t0, t1));
        const hi = Math.min(1, Math.max(t0, t1));
        if (lo <= hi) {
          const ya = a.y + (b.y - a.y) * lo;
          const yb = a.y + (b.y - a.y) * hi;
          yLo = Math.min(ya, yb);
          yHi = Math.max(ya, yb);
        }
      }
      const y0 = Math.floor((yLo - pad) / cell);
      const y1 = Math.floor((yHi + pad) / cell);
      for (let cy = y0; cy <= y1; cy++) visit(this.key(cx, cy));
    }
  }

  private insert(i: number): void {
    this.forCells(this.points[i], this.points[i + 1], 1e-6, (key) => {
      const list = this.cells.get(key);
      if (list) list.push(i);
      else this.cells.set(key, [i]);
    });
  }

  /** Indices of pieces that may come within `pad` of the piece a-b, each once, in ascending order. */
  near(a: Vec, b: Vec, pad = 1e-6): number[] {
    const found = new Set<number>();
    this.forCells(a, b, pad, (key) => {
      const list = this.cells.get(key);
      if (list) for (const i of list) found.add(i);
    });
    return [...found].sort((x, y) => x - y);
  }
}

const grids = new WeakMap<Polyline, SegmentGrid>();

export function gridOf(poly: Polyline): SegmentGrid {
  let grid = grids.get(poly);
  if (!grid) {
    grid = new SegmentGrid(poly.points, 25);
    grids.set(poly, grid);
  }
  return grid;
}
