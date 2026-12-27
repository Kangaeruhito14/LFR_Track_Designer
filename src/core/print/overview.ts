/** The whole track on one page, with its name and its main numbers. */
import { factsOf } from '../analysis/facts';
import type { TrackDocument } from '../document/types';
import * as B from '../geometry/bounds';
import type { SceneNode } from '../scene/nodes';
import { shorten, wrapText } from '../text';
import { formatDistance, formatLength, trimNumber } from '../units';
import { INK, MUTED, rectangle, rules, scaleBar, words } from './marks';
import type { PaperSize, PrintOptions } from './options';
import type { Page } from './page';

/** Name and value, in the order they are printed. */
export function factRows(doc: TrackDocument): [string, string][] {
  const f = factsOf(doc);
  const unit = doc.displayUnit;
  return [
    ['Board', `${formatDistance(doc.board.widthMm)} × ${formatDistance(doc.board.heightMm)}`],
    ['Line width', formatLength(doc.line.widthMm, unit)],
    [f.lap ? 'One lap' : 'Start to finish', f.routeMm === null ? 'Not complete' : formatDistance(f.routeMm)],
    ['Tightest bend', f.tightestMm === null ? 'None' : `${formatLength(f.tightestMm, unit)} radius`],
    ['Sharp corners', String(f.corners)],
    ['Junctions', String(f.junctions)],
  ];
}

export function overviewPage(doc: TrackDocument, paper: PaperSize, orientation: PrintOptions['orientation']): Page {
  const { widthMm: W, heightMm: H } = doc.board;
  const lying = orientation === 'landscape' || (orientation === 'auto' && W >= H);
  const [pw, ph] = lying ? [paper.heightMm, paper.widthMm] : [paper.widthMm, paper.heightMm];
  // Everything grows with the paper, so an A1 overview can be read from as far away as an A4 one.
  const k = Math.min(paper.widthMm / 210, 3);
  const m = 12 * k;
  const inner = pw - 2 * m;
  const marks: SceneNode[] = [words(m, m + 6 * k, shorten(doc.title, 8 * k, inner, true), 8 * k, { bold: true })];

  const credits = [doc.titleBlock.event, doc.titleBlock.designer && `Designed by ${doc.titleBlock.designer}`].filter(Boolean).join('  ·  ');
  let top = m + 11 * k;
  if (credits) {
    marks.push(words(m, m + 12.5 * k, shorten(credits, 3.8 * k, inner), 3.8 * k, { color: MUTED }));
    top += 6 * k;
  }

  const notes = doc.titleBlock.notes.trim() ? wrapText(doc.titleBlock.notes.trim(), 3.4 * k, inner).slice(0, 6) : [];
  const foot = (24 + notes.length * 4.4) * k;
  const scale = Math.min(inner / W, (ph - top - m - foot) / H);
  const x = m + (inner - W * scale) / 2;
  marks.push(rules([rectangle(x, top, W * scale, H * scale)], 0.3 * k, INK));

  const rows = factRows(doc);
  const base = ph - m - foot + 10 * k;
  const step = inner / rows.length;
  rows.forEach(([name, value], i) => marks.push(
    words(m + i * step, base, name, 2.8 * k, { color: MUTED }),
    words(m + i * step, base + 4.8 * k, shorten(value, 3.6 * k, step - 2 * k, true), 3.6 * k, { bold: true }),
  ));
  notes.forEach((text, i) => marks.push(words(m, base + (11 + i * 4.4) * k, text, 3.4 * k)));
  marks.push(
    ...scaleBar(m, ph - m - 4 * k, scale, inner * 0.4),
    words(pw - m, ph - m - 2 * k, `Scale 1:${trimNumber(1 / scale, 1)}. Not for building: print at full size for that.`, 2.8 * k, { align: 'end', color: MUTED }),
  );
  return { widthMm: pw, heightMm: ph, label: 'Overview', marks, view: { area: B.rect(0, 0, W, H), x, y: top, scale } };
}
