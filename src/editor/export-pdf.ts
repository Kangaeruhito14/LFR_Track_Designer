/**
 * Vector PDF export — a print-ready drawing, not a screenshot of one.
 *
 * The button said "Vector PDF" and called `jsPDF.html()`, which rasterises
 * through html2canvas. So the output was a bitmap in a PDF wrapper, at whatever
 * the screen happened to be, and in practice it produced no file at all
 * (html2canvas failed to load; and `.html()` on a detached SVG element renders
 * blank even when it does). A label that promises vector and delivers a
 * screenshot is the kind of thing §148 exists to stop.
 *
 * This draws the track into the PDF with jsPDF's vector primitives, straight
 * from the semantic track model. Nothing is rasterised, so the result stays
 * sharp at any zoom, prints at a stated scale, and can be measured off the
 * page — which is the entire reason a track designer wants a PDF (§93
 * "print-ready", §94 print system).
 *
 * It is the second consumer of `track-model`, after the validator, which is the
 * point of §162: the document model is written once and the exporters read it,
 * rather than each of them re-deriving geometry from the canvas.
 */
import { jsPDF } from 'jspdf';
import type { TrackModel, TrackElement } from './track-model';

export type PaperSize = 'a4' | 'a3' | 'a2' | 'letter' | 'tabloid';
export type Orientation = 'portrait' | 'landscape';

export interface PrintOptions {
  paper: PaperSize;
  orientation: Orientation;
  /** Millimetres of paper margin on every side. */
  marginMm: number;
  /**
   * Denominator of the drawing scale — 20 means 1:20. `'fit'` picks the
   * roundest scale that fits the sheet, which is what a drafter would do.
   */
  scaleDenominator: number | 'fit';
  cropMarks: boolean;
  dimensions: boolean;
  titleBlock: boolean;
  /** Continue across extra sheets when the drawing does not fit. */
  tile: boolean;
  projectName: string;
}

export const DEFAULT_PRINT_OPTIONS: PrintOptions = {
  paper: 'a4',
  orientation: 'landscape',
  marginMm: 12,
  scaleDenominator: 'fit',
  cropMarks: false,
  dimensions: true,
  titleBlock: true,
  tile: false,
  projectName: 'Untitled Track',
};

/** Paper sizes in millimetres, portrait. */
const PAPER_MM: Record<PaperSize, [number, number]> = {
  a4: [210, 297],
  a3: [297, 420],
  a2: [420, 594],
  letter: [215.9, 279.4],
  tabloid: [279.4, 431.8],
};

/** Scales a drafter would actually write on a drawing. */
const PREFERRED_SCALES = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];

export function paperExtent(paper: PaperSize, orientation: Orientation): { w: number; h: number } {
  const [pw, ph] = PAPER_MM[paper];
  return orientation === 'landscape' ? { w: ph, h: pw } : { w: pw, h: ph };
}

/**
 * Choose the largest preferred scale at which the drawing still fits.
 * Returns the denominator, so 20 means 1:20.
 */
export function chooseScale(
  contentMm: { width: number; height: number },
  drawableMm: { w: number; h: number },
): number {
  for (const s of PREFERRED_SCALES) {
    if (contentMm.width / s <= drawableMm.w && contentMm.height / s <= drawableMm.h) return s;
  }
  return PREFERRED_SCALES[PREFERRED_SCALES.length - 1];
}

export interface Placement {
  scale: number;
  /** Where the model's origin lands on the page, in paper millimetres. */
  originX: number;
  originY: number;
  drawable: { w: number; h: number };
  content: { minX: number; minY: number; width: number; height: number };
}

export function contentBounds(model: TrackModel) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const e of model.elements) {
    if (!e.bounds) continue;
    minX = Math.min(minX, e.bounds.minX);
    minY = Math.min(minY, e.bounds.minY);
    maxX = Math.max(maxX, e.bounds.maxX);
    maxY = Math.max(maxY, e.bounds.maxY);
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, width: 0, height: 0 };
  return { minX, minY, width: maxX - minX, height: maxY - minY };
}

/** Title block height, in paper millimetres. */
const TITLE_H = 22;

export function planSheet(model: TrackModel, o: PrintOptions): Placement {
  const paper = paperExtent(o.paper, o.orientation);
  const reserved = o.titleBlock ? TITLE_H : 0;
  const drawable = {
    w: paper.w - o.marginMm * 2,
    h: paper.h - o.marginMm * 2 - reserved,
  };
  const content = contentBounds(model);
  const scale =
    o.scaleDenominator === 'fit'
      ? chooseScale({ width: content.width, height: content.height }, drawable)
      : o.scaleDenominator;

  // Centre what fits; tiled output anchors at the margin instead.
  const drawnW = content.width / scale;
  const drawnH = content.height / scale;
  const originX = o.tile
    ? o.marginMm
    : o.marginMm + Math.max(0, (drawable.w - drawnW) / 2);
  const originY = o.tile
    ? o.marginMm
    : o.marginMm + Math.max(0, (drawable.h - drawnH) / 2);

  return { scale, originX, originY, drawable, content };
}

/** Model millimetres → paper millimetres. Shared with the print preview. */
export const projectToPaper = (pl: Placement, x: number, y: number, tileX = 0, tileY = 0) => ({
  x: pl.originX + (x - pl.content.minX) / pl.scale - tileX,
  y: pl.originY + (y - pl.content.minY) / pl.scale - tileY,
});

const COLOUR: Record<string, [number, number, number]> = {
  centreline: [17, 17, 17],
  junction: [180, 60, 20],
  marker: [20, 110, 60],
  checkpoint: [30, 90, 170],
  gap: [200, 140, 20],
  bridge: [120, 60, 160],
  obstacle: [110, 110, 110],
  annotation: [140, 140, 140],
};

function drawElement(doc: jsPDF, el: TrackElement, pl: Placement, model: TrackModel, tx: number, ty: number) {
  if (el.points.length < 2) return;
  const c = COLOUR[el.kind] ?? COLOUR.annotation;
  doc.setDrawColor(c[0], c[1], c[2]);

  // The line is drawn at its real width, scaled — so a 20 mm track at 1:20
  // prints as a 1 mm line, and measuring the print gives the right answer.
  const w = el.kind === 'centreline' ? Math.max(0.12, model.trackWidthMm / pl.scale) : 0.35;
  doc.setLineWidth(w);
  doc.setLineJoin('round');
  doc.setLineCap?.('round');

  const first = projectToPaper(pl, el.points[0].x, el.points[0].y, tx, ty);
  const deltas: [number, number][] = [];
  let prev = first;
  for (let i = 1; i < el.points.length; i++) {
    const p = projectToPaper(pl, el.points[i].x, el.points[i].y, tx, ty);
    deltas.push([p.x - prev.x, p.y - prev.y]);
    prev = p;
  }
  // jsPDF emits these as a single vector path.
  doc.lines(deltas, first.x, first.y, [1, 1], 'S', el.closed);
}

function drawCropMarks(doc: jsPDF, o: PrintOptions) {
  const paper = paperExtent(o.paper, o.orientation);
  const m = o.marginMm;
  const len = 5;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.2);
  const corners: [number, number][] = [
    [m, m], [paper.w - m, m], [m, paper.h - m], [paper.w - m, paper.h - m],
  ];
  for (const [x, y] of corners) {
    doc.line(x - len, y, x - len / 5, y);
    doc.line(x + len / 5, y, x + len, y);
    doc.line(x, y - len, x, y - len / 5);
    doc.line(x, y + len / 5, x, y + len);
  }
}

function drawDimensions(doc: jsPDF, pl: Placement, o: PrintOptions) {
  if (pl.content.width <= 0) return;
  const a = projectToPaper(pl, pl.content.minX, pl.content.minY + pl.content.height);
  const b = projectToPaper(pl, pl.content.minX + pl.content.width, pl.content.minY + pl.content.height);
  const y = b.y + 6;
  doc.setDrawColor(120, 120, 120);
  doc.setLineWidth(0.15);
  doc.line(a.x, y, b.x, y);
  doc.line(a.x, y - 1.5, a.x, y + 1.5);
  doc.line(b.x, y - 1.5, b.x, y + 1.5);
  doc.setFontSize(7);
  doc.setTextColor(90, 90, 90);
  doc.text(`${Math.round(pl.content.width)} mm`, (a.x + b.x) / 2, y - 1, { align: 'center' });

  const top = projectToPaper(pl, pl.content.minX, pl.content.minY);
  const x = a.x - 6;
  doc.line(x, top.y, x, a.y);
  doc.line(x - 1.5, top.y, x + 1.5, top.y);
  doc.line(x - 1.5, a.y, x + 1.5, a.y);
  doc.text(`${Math.round(pl.content.height)} mm`, x - 1.5, (top.y + a.y) / 2, {
    align: 'center',
    angle: 90,
  });
}

function drawTitleBlock(doc: jsPDF, model: TrackModel, pl: Placement, o: PrintOptions, sheet: string) {
  const paper = paperExtent(o.paper, o.orientation);
  const top = paper.h - o.marginMm - TITLE_H + 4;
  doc.setDrawColor(160, 160, 160);
  doc.setLineWidth(0.3);
  doc.line(o.marginMm, top, paper.w - o.marginMm, top);

  doc.setTextColor(20, 20, 20);
  doc.setFontSize(11);
  doc.text(o.projectName, o.marginMm, top + 6);

  doc.setFontSize(7);
  doc.setTextColor(100, 100, 100);
  const len =
    model.totalLengthMm >= 1000
      ? `${(model.totalLengthMm / 1000).toFixed(2)} m`
      : `${Math.round(model.totalLengthMm)} mm`;
  const minR = Number.isFinite(model.minRadiusMm) ? `${Math.round(model.minRadiusMm)} mm` : '—';
  const facts = [
    `Scale 1:${pl.scale}`,
    `Arena ${Math.round(model.arena.widthMm)} × ${Math.round(model.arena.heightMm)} mm`,
    `Path ${len}`,
    `Line ${model.trackWidthMm} mm`,
    `Min radius ${minR}`,
    `Turns ${model.turns}`,
    `Crossings ${model.crossings.length}`,
  ];
  doc.text(facts.join('     '), o.marginMm, top + 11);
  doc.text(sheet, paper.w - o.marginMm, top + 11, { align: 'right' });

  doc.setFontSize(6);
  doc.setTextColor(150, 150, 150);
  doc.text(
    'Drawn to scale from the design document. Measurements are of the track centreline.',
    o.marginMm,
    top + 15.5,
  );
}

/**
 * Render the model into a jsPDF document.
 *
 * Returned rather than saved so this stays testable and so callers can choose
 * to save, preview or attach it.
 */
export function buildTrackPDF(model: TrackModel, options: Partial<PrintOptions> = {}): jsPDF {
  const o: PrintOptions = { ...DEFAULT_PRINT_OPTIONS, ...options };
  const paper = paperExtent(o.paper, o.orientation);
  const doc = new jsPDF({ unit: 'mm', format: [paper.w, paper.h], orientation: o.orientation });
  const pl = planSheet(model, o);

  const drawnW = pl.content.width / pl.scale;
  const drawnH = pl.content.height / pl.scale;
  const cols = o.tile ? Math.max(1, Math.ceil(drawnW / pl.drawable.w)) : 1;
  const rows = o.tile ? Math.max(1, Math.ceil(drawnH / pl.drawable.h)) : 1;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r + c > 0) doc.addPage([paper.w, paper.h], o.orientation);
      const tx = c * pl.drawable.w;
      const ty = r * pl.drawable.h;

      for (const el of model.elements) drawElement(doc, el, pl, model, tx, ty);

      if (o.cropMarks) drawCropMarks(doc, o);
      if (o.dimensions && !o.tile) drawDimensions(doc, pl, o);
      if (o.titleBlock) {
        drawTitleBlock(doc, model, pl, o, cols * rows > 1 ? `Sheet ${r * cols + c + 1} of ${cols * rows}` : '');
      }
    }
  }
  return doc;
}

/** How many sheets the current options will produce. */
export function sheetCount(model: TrackModel, options: Partial<PrintOptions> = {}): { cols: number; rows: number } {
  const o: PrintOptions = { ...DEFAULT_PRINT_OPTIONS, ...options };
  const pl = planSheet(model, o);
  if (!o.tile) return { cols: 1, rows: 1 };
  return {
    cols: Math.max(1, Math.ceil(pl.content.width / pl.scale / pl.drawable.w)),
    rows: Math.max(1, Math.ceil(pl.content.height / pl.scale / pl.drawable.h)),
  };
}

export const PAPER_SIZES: PaperSize[] = ['a4', 'a3', 'a2', 'letter', 'tabloid'];
export const SCALE_CHOICES: (number | 'fit')[] = ['fit', 1, 2, 5, 10, 20, 25, 50, 100, 200];
