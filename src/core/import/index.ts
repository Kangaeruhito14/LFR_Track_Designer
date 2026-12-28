/** Opens any file this program understands, and says what it could not read. */
import { createDocument } from '../document/create';
import { pasteFragment } from '../document/edit';
import type { Id, TrackDocument, TrackElement } from '../document/types';
import { parseDocument, writeDocument } from '../document/parse';
import { type Drawing, type Imported, toElements } from './drawing';
import { readLegacy } from './legacy';
import { readSvg } from './svg';

export { type Drawing, UNIT_MM } from './drawing';

/** Files larger than this are not tracks. */
export const MOST_BYTES = 45_000_000;

export type Opened =
  | { readonly kind: 'track'; readonly doc: TrackDocument; readonly notes: readonly string[] }
  /** A drawing without the meaning of a track. The person decides how large it is. */
  | { readonly kind: 'drawing'; readonly drawing: Drawing; readonly name: string }
  | { readonly kind: 'error'; readonly message: string };

const error = (message: string): Opened => ({ kind: 'error', message });

export function openText(text: string, fileName = ''): Opened {
  const name = fileName.replace(/\.[^.]*$/, '').replace(/\.trackforge$/, '').slice(0, 120) || 'Imported track';
  const start = text.replace(/^\ufeff/, '').trimStart();
  if (start.startsWith('<')) {
    const drawing = readSvg(start);
    if (!drawing) return error('This file looks like SVG but cannot be read. Open it in a drawing program and save it again as plain SVG.');
    return drawing.shapes.length === 0 ? error('There are no lines or shapes in this file.') : { kind: 'drawing', drawing, name };
  }
  let input: unknown;
  try {
    input = JSON.parse(start);
  } catch {
    return error('This is not a file that TrackForge can open. It opens its own track files, SVG drawings, and pictures.');
  }
  const old = readLegacy(input);
  if (old) {
    return old.shapes.length === 0 && old.markers.length === 0
      ? error(['Nothing in this old file could be read.', ...old.notes].join(' ')) : { kind: 'drawing', drawing: old, name };
  }
  const parsed = parseDocument(input);
  return parsed.ok ? { kind: 'track', doc: parsed.doc, notes: parsed.warnings } : error(parsed.error);
}

/** Lines of this width follow the track's own line, so that changing it once changes them all. */
const following = (elements: readonly TrackElement[], widthMm: number): TrackElement[] => elements.map((e) => {
  if (e.type !== 'path' || e.widthMm !== widthMm) return e;
  const { widthMm: _, ...rest } = e;
  return rest;
});

/** Makes a new track from a drawing, `scale` times its size. */
export function trackFromDrawing(drawing: Drawing, name: string, scale = 1): { doc: TrackDocument; notes: readonly string[] } {
  const made: Imported = toElements(drawing, [scale, 0, 0, scale, 0, 0]);
  const round = (v: number) => Math.round(v * scale * 100) / 100;
  const blank = createDocument({ title: name, widthMm: round(drawing.widthMm), heightMm: round(drawing.heightMm) });
  const widthMm = made.lineWidthMm ?? blank.line.widthMm;
  // The same gate as every other file, so nothing gets in that could not be saved and opened again.
  const parsed = parseDocument(JSON.parse(writeDocument({ ...blank, line: { ...blank.line, widthMm }, elements: following(made.elements, widthMm) })));
  return parsed.ok ? { doc: parsed.doc, notes: [...made.notes, ...parsed.warnings] } : { doc: blank, notes: [parsed.error] };
}

/** Puts a drawing into the middle of a track that is already there. `ids` are the new things on it. */
export function addDrawing(doc: TrackDocument, drawing: Drawing, scale = 1): { doc: TrackDocument; ids: ReadonlySet<Id>; notes: readonly string[] } {
  const middle = (board: number, size: number) => Math.round((board - size * scale) / 2);
  const made = toElements(drawing, [scale, 0, 0, scale, middle(doc.board.widthMm, drawing.widthMm), middle(doc.board.heightMm, drawing.heightMm)], doc.board.color);
  const alone = { ...createDocument(), layers: doc.layers, elements: following(made.elements, doc.line.widthMm) };
  const parsed = parseDocument(JSON.parse(writeDocument(alone)));
  if (!parsed.ok) return { doc, ids: new Set(), notes: [parsed.error] };
  return { ...pasteFragment(doc, { elements: parsed.doc.elements, assets: {} }), notes: [...made.notes, ...parsed.warnings] };
}
