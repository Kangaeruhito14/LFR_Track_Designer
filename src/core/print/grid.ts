/** How a board is divided into pages that overlap a little. */
import type { Board } from '../document/types';
import * as B from '../geometry/bounds';
import { type Segment, line, segEnd, segStart } from '../geometry/segment';
import { dist, lerp, rotate, toRad } from '../geometry/vec';
import { fillPolygon, strokePolygons } from '../raster';
import type { Contour, ImageNode, Scene, SceneNode, TextNode } from '../scene/nodes';
import { LINE_HEIGHT, textWidth } from '../text';
import type { PrintOptions } from './options';

export interface Grid {
  readonly board: Board;
  readonly paperW: number;
  readonly paperH: number;
  /** The part of the paper that shows the track. */
  readonly w: number;
  readonly h: number;
  readonly overlapMm: number;
  readonly cols: number;
  readonly rows: number;
}

/** Pages needed to cover a length. */
const count = (total: number, size: number, overlap: number): number =>
  total <= size + 0.01 ? 1 : Math.ceil((total - overlap - 0.01) / (size - overlap));

/** Null when margins and overlap leave nothing to print on. */
export function gridOn(board: Board, paperW: number, paperH: number, options: Pick<PrintOptions, 'marginMm' | 'overlapMm'>): Grid | null {
  const { marginMm, overlapMm } = options;
  const w = paperW - 2 * marginMm;
  const h = paperH - 2 * marginMm;
  if (w - overlapMm < 20 || h - overlapMm < 20) return null;
  return { board, paperW, paperH, w, h, overlapMm, cols: count(board.widthMm, w, overlapMm), rows: count(board.heightMm, h, overlapMm) };
}

/** The part of the board on one page. */
export function cellArea(grid: Grid, row: number, col: number): B.Bounds {
  const x = col * (grid.w - grid.overlapMm);
  const y = row * (grid.h - grid.overlapMm);
  return { minX: x, minY: y, maxX: Math.min(grid.board.widthMm, x + grid.w), maxY: Math.min(grid.board.heightMm, y + grid.h) };
}

/** Rows are letters and columns are numbers: A1, A2, B1. A single row or column is only numbered. */
export function cellName(grid: Grid, row: number, col: number): string {
  if (grid.rows === 1 || grid.cols === 1) return `${row + col + 1}`;
  let letters = '';
  for (let i = row + 1; i > 0; i = Math.floor((i - 1) / 26)) letters = String.fromCharCode(65 + ((i - 1) % 26)) + letters;
  return `${letters}${col + 1}`;
}

/** Long straight pieces are cut up, because the box around a long diagonal covers far too much. */
const inShortPieces = (contour: Contour): Contour => ({
  ...contour,
  segs: contour.segs.flatMap((seg): Segment[] => {
    if (seg.kind !== 'line') return [seg];
    const [a, b] = [segStart(seg), segEnd(seg)];
    const n = Math.max(1, Math.ceil(dist(a, b) / 40));
    return Array.from({ length: n }, (_, i) => line(lerp(a, b, i / n), lerp(a, b, (i + 1) / n)));
  }),
});

function boxOf(node: TextNode | ImageNode): B.Bounds {
  let [x0, y0, x1, y1] = node.kind === 'image' ? [-node.widthMm / 2, -node.heightMm / 2, node.widthMm / 2, node.heightMm / 2] : [0, 0, 0, 0];
  if (node.kind === 'text') {
    const w = textWidth(node.text, node.sizeMm, node.bold);
    x0 = node.align === 'start' ? 0 : node.align === 'middle' ? -w / 2 : -w;
    x1 = x0 + w;
    y0 = -node.sizeMm;
    y1 = (node.text.split('\n').length - 1) * node.sizeMm * LINE_HEIGHT + node.sizeMm * 0.3;
  }
  const corners = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  return B.ofPoints(corners.map((p) => {
    const q = rotate(p, toRad(node.rotation));
    return { x: node.x + q.x, y: node.y + q.y };
  }));
}

/** Boxes that together cover everything that is not plain board. */
function* inkBoxes(scene: Scene): Generator<B.Bounds> {
  const boxes = function* (node: SceneNode): Generator<B.Bounds> {
    if (node.kind === 'text' || node.kind === 'image') yield boxOf(node);
    else if (node.kind === 'shape') {
      if (node.fill && node.fill !== scene.background) for (const c of node.contours) yield B.ofPoints(fillPolygon(c));
      if (node.stroke && node.stroke.color !== scene.background) {
        for (const c of node.contours) for (const p of strokePolygons(inShortPieces(c), node.stroke)) yield B.ofPoints(p);
      }
    }
  };
  // Clipped shapes always lie on an area that was drawn before them.
  for (const node of scene.nodes) yield* boxes(node);
}

/** Which pages have something on them, by row and column. */
export function inkedCells(grid: Grid, scene: Scene): boolean[][] {
  const used = Array.from({ length: grid.rows }, () => new Array<boolean>(grid.cols).fill(false));
  const [dx, dy] = [grid.w - grid.overlapMm, grid.h - grid.overlapMm];
  for (const b of inkBoxes(scene)) {
    const c0 = Math.max(0, Math.ceil((b.minX - grid.w) / dx));
    const c1 = Math.min(grid.cols - 1, Math.floor(b.maxX / dx));
    const r0 = Math.max(0, Math.ceil((b.minY - grid.h) / dy));
    const r1 = Math.min(grid.rows - 1, Math.floor(b.maxY / dy));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) used[r][c] = true;
  }
  return used;
}
