/** Pages that are put together to make the board, and the page that explains how. */
import type { TrackDocument } from '../document/types';
import * as B from '../geometry/bounds';
import { type Contour, type SceneNode, polyline } from '../scene/nodes';
import { shorten } from '../text';
import { formatDistance, trimNumber } from '../units';
import { type Grid, cellArea, cellName } from './grid';
import { FAINT, INK, MUTED, block, rectangle, rules, testBar, words } from './marks';
import type { PrintOptions } from './options';
import type { Page } from './page';

export function tilePages(doc: TrackDocument, grid: Grid, used: readonly (readonly boolean[])[], options: PrintOptions): Page[] {
  const pages: Page[] = [];
  const total = used.flat().filter(Boolean).length;
  used.forEach((line, row) => line.forEach((shown, col) => {
    if (!shown) return;
    const area = cellArea(grid, row, col);
    pages.push({
      widthMm: grid.paperW, heightMm: grid.paperH, label: cellName(grid, row, col),
      view: { area, x: options.marginMm, y: options.marginMm, scale: 1 },
      marks: options.marks ? [
        ...(hasTicks(options) ? cutTicks(options.marginMm, area) : []), ...(hasCrosses(options) ? crosses(grid, used, row, col, options.marginMm) : []),
        ...names(doc, grid, used, row, col, options.marginMm, `page ${pages.length + 1} of ${total}`),
      ] : [],
    });
  }));
  if (options.map && pages.length > 1) pages.unshift(mapPage(doc, grid, used, options));
  return pages;
}

/** A narrow margin has no room for ticks, and a narrow overlap none for crosses. */
const hasTicks = (o: PrintOptions): boolean => o.marks && o.marginMm >= 3;
const hasCrosses = (o: PrintOptions): boolean => o.marks && o.overlapMm >= 4;

/** Ticks in the margin at the four corners of the picture. Pages are cut from tick to tick. */
function cutTicks(m: number, area: B.Bounds): SceneNode[] {
  const [w, h] = [B.width(area), B.height(area)];
  const t = Math.min(m - 1, 6);
  return [rules([[0, 0], [w, 0], [0, h], [w, h]].flatMap(([x, y]) => {
    const [sx, sy] = [x === 0 ? -1 : 1, y === 0 ? -1 : 1];
    return [
      polyline([{ x: m + x + sx, y: m + y }, { x: m + x + sx * t, y: m + y }]),
      polyline([{ x: m + x, y: m + y + sy }, { x: m + x, y: m + y + sy * t }]),
    ];
  }), 0.15)];
}

const isUsed = (used: readonly (readonly boolean[])[], row: number, col: number): boolean => used[row]?.[col] ?? false;

/** Crosses in the overlap. Both pages show them at the same place of the board, so they meet when the pages fit. */
function crosses(grid: Grid, used: readonly (readonly boolean[])[], row: number, col: number, m: number): SceneNode[] {
  const { overlapMm: lap } = grid;
  const area = cellArea(grid, row, col);
  const r = Math.min(3, lap / 2 - 0.5);
  const out: Contour[] = [];
  const put = (bx: number, by: number) => {
    if (!B.contains(area, { x: bx, y: by })) return;
    const [x, y] = [m + bx - area.minX, m + by - area.minY];
    out.push(polyline([{ x: x - r, y }, { x: x + r, y }]), polyline([{ x, y: y - r }, { x, y: y + r }]));
  };
  /** Middle of the overlap after a column or row. */
  const seamX = (c: number) => (c + 1) * (grid.w - lap) + lap / 2;
  const seamY = (i: number) => (i + 1) * (grid.h - lap) + lap / 2;
  for (const share of [0.25, 0.75]) {
    const x = area.minX + B.width(area) * share;
    const y = area.minY + B.height(area) * share;
    if (isUsed(used, row, col + 1)) put(seamX(col), y);
    if (isUsed(used, row, col - 1)) put(seamX(col - 1), y);
    if (isUsed(used, row + 1, col)) put(x, seamY(row));
    if (isUsed(used, row - 1, col)) put(x, seamY(row - 1));
  }
  return out.length > 0 ? [rules(out, 0.2, FAINT)] : [];
}

/** The page's own name, and the names of its neighbours, in the margin. */
function names(
  doc: TrackDocument, grid: Grid, used: readonly (readonly boolean[])[], row: number, col: number, m: number, count: string,
): SceneNode[] {
  if (m < 5) return [];
  const area = cellArea(grid, row, col);
  const [w, h] = [B.width(area), B.height(area)];
  const size = Math.min(3.2, m * 0.42);
  const out = [
    words(m + 8, m - 1.6, cellName(grid, row, col), size * 1.25, { bold: true }),
    words(m + 8 + 4 * size, m - 1.6, shorten(`${count}  ·  print at 100 %  ·  ${doc.title}`, size, grid.w - 16 - 4 * size), size),
  ];
  const side = { align: 'middle' as const, color: MUTED };
  if (isUsed(used, row, col + 1)) out.push(words(m + w + m * 0.68, m + h / 2, cellName(grid, row, col + 1), size, { ...side, rotation: 90 }));
  if (isUsed(used, row, col - 1)) out.push(words(m * 0.32, m + h / 2, cellName(grid, row, col - 1), size, { ...side, rotation: -90 }));
  if (isUsed(used, row + 1, col)) out.push(words(m + w / 2, m + h + m * 0.62, cellName(grid, row + 1, col), size, side));
  return out;
}

/** The first page: which page goes where, how to join them, and a bar to test the size with. */
function mapPage(doc: TrackDocument, grid: Grid, used: readonly (readonly boolean[])[], options: PrintOptions): Page {
  const { widthMm: W, heightMm: H } = doc.board;
  const total = used.flat().filter(Boolean).length;
  // The map of long strips still goes on a page of ordinary shape.
  const pw = options.layout === 'strips' ? 297 : grid.paperW;
  const ph = options.layout === 'strips' ? 210 : grid.paperH;
  const m = Math.max(options.marginMm, 10);
  const scale = Math.min((pw - 2 * m) / W, (ph - 2 * m - 74) / H);
  const [x, y] = [m, m + 20];

  const outlines: Contour[] = [];
  const labels: SceneNode[] = [];
  const size = Math.max(2.4, Math.min(9, Math.min(grid.w, grid.h) * scale * 0.34));
  used.forEach((line, row) => line.forEach((shown, col) => {
    if (!shown) return;
    const a = cellArea(grid, row, col);
    outlines.push(rectangle(x + a.minX * scale, y + a.minY * scale, B.width(a) * scale, B.height(a) * scale));
    const { x: bx, y: by } = B.center(a);
    labels.push(words(x + bx * scale, y + by * scale + size * 0.36, cellName(grid, row, col), size, { align: 'middle', bold: true, color: '#0c4a6e' }));
  }));

  const foot = y + H * scale + 11;
  const steps = [
    '1.  Print at 100 %. In the print window choose "Actual size", not "Fit". The bar below must measure exactly 100 mm.',
    `2.  Cut each page along the right and bottom edge of its picture${hasTicks(options) ? ', from tick to tick' : ''}.`,
    `3.  Lay the cut edge over the next page so that the ${hasCrosses(options) ? 'grey crosses' : 'lines'} meet.`,
    '4.  Tape the joints from below. Tape on top can catch a wheel or a sensor.',
  ];
  const blank = grid.rows * grid.cols - total;
  return {
    widthMm: pw, heightMm: ph, label: 'Map',
    view: { area: B.rect(0, 0, W, H), x, y, scale },
    marks: [
      words(m, m + 6, shorten(doc.title, 7, pw - 2 * m, true), 7, { bold: true }),
      words(m, m + 13, `${total} pages for ${formatDistance(W)} × ${formatDistance(H)}. This map is 1:${trimNumber(1 / scale, 1)}.`, 3.6),
      // The track shines through, so the names can be read without covering any of it.
      block(x, y, W * scale, H * scale, '#ffffff', 0.72),
      rules(outlines, 0.25, '#0284c7'),
      rules([rectangle(x, y, W * scale, H * scale)], 0.4, INK),
      ...labels,
      ...steps.map((text, i) => words(m, foot + i * 5.6, text, Math.min(3.6, (pw - 2 * m) / 52))),
      ...testBar(m + 4, foot + 30),
      ...(blank > 0 ? [words(m, foot + 40, `${blank} empty ${blank === 1 ? 'page was' : 'pages were'} left out.`, 3.2, { color: MUTED })] : []),
    ],
  };
}
