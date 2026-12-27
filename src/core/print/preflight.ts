/** Things worth knowing before paper and ink are used. */
import type { TrackDocument } from '../document/types';
import { isVisible } from '../document/paths';
import { luminance } from '../color';
import { checkDrawing } from '../rules/drawing';
import type { PrintOptions } from './options';
import type { PrintPlan } from './plan';

export interface PrintNote {
  readonly severity: 'warning' | 'info';
  readonly text: string;
}

/** Longest side a PDF page can have without a setting that some programs ignore. */
const PLAIN_PDF_MM = (14400 / 72) * 25.4;

const things = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export function preflight(doc: TrackDocument, options: PrintOptions, plan: PrintPlan): PrintNote[] {
  const notes: PrintNote[] = [];
  const warn = (text: string) => notes.push({ severity: 'warning', text });
  const tell = (text: string) => notes.push({ severity: 'info', text });
  const real = options.layout !== 'overview';

  const errors = checkDrawing(doc).filter((f) => f.severity === 'error').length;
  if (errors > 0) warn(`The check found ${things(errors, 'error')} in this track. Look at the Check panel before you print.`);

  const lines = doc.elements.filter((e) => e.type === 'path' || e.type === 'component');
  const hidden = lines.filter((e) => !isVisible(doc, e)).length;
  if (hidden > 0) warn(`${things(hidden, 'line is', 'lines are')} hidden and will not print.`);
  const silent = new Set(doc.layers.filter((l) => !l.prints).map((l) => l.id));
  const planned = lines.filter((e) => isVisible(doc, e) && silent.has(e.layerId)).length;
  if (planned > 0) warn(`${things(planned, 'line lies', 'lines lie')} on a layer that does not print.`);

  if (real) {
    for (const e of doc.elements) {
      if (e.type !== 'image' || !isVisible(doc, e) || silent.has(e.layerId) || !Object.hasOwn(doc.assets, e.assetId)) continue;
      const dpi = doc.assets[e.assetId].widthPx / (e.widthMm / 25.4);
      if (dpi < 72) warn(`The picture "${doc.assets[e.assetId].name}" prints at only ${Math.round(dpi)} dots per inch and will look coarse.`);
    }
    if (luminance(doc.board.color) < 0.8 && options.layout !== 'sheet') tell('The board is not white, so every page uses a lot of ink.');
  }

  if ((options.layout === 'tiles' || options.layout === 'strips') && !plan.problem) {
    if (options.marginMm < 5) warn('Most office printers cannot print closer than 5 mm to the edge of the paper.');
    if (options.overlapMm < 4) tell('With less than 4 mm of overlap there are no alignment crosses.');
    if (options.marks && options.marginMm < 5) tell('The margin is too narrow for page names.');
  }

  const longest = Math.max(0, ...plan.pages.map((p) => Math.max(p.widthMm, p.heightMm)));
  if (longest > PLAIN_PDF_MM) {
    warn('A page is longer than 5.08 m. PDF can hold it, but some programs open it at the wrong size. Ask the print shop to check the size, or send the SVG.');
  }
  return notes;
}
