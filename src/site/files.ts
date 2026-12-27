/**
 * Files of the templates that can be downloaded without opening the studio. They are made when the
 * site is built, by the same code that makes them in the studio.
 */
import type { TrackDocument } from '@/core/document/types';
import { exportDxfOutlines } from '@/core/export/dxf';
import { pagesToPdf } from '@/core/export/pdf';
import { exportSvg } from '@/core/export/svg';
import { DEFAULT_PRINT, type PrintOptions } from '@/core/print/options';
import { planPrint } from '@/core/print/plan';
import { buildScene } from '@/core/scene/build';
import { trimNumber } from '@/core/units';
import { TEMPLATES, type Template } from '@/templates';

export interface ReadyFile {
  /** Address of the file: /files/<name> */
  readonly name: string;
  readonly label: string;
  readonly detail: string;
  readonly data: string | Uint8Array<ArrayBuffer>;
}

/** The date inside the PDFs. With the day of the build, every build would give different files. */
const MADE = new Date('2026-12-27T00:00:00Z');

/** "45 kB" */
const sizeOf = (data: ReadyFile['data']): string => `${trimNumber(Math.max(1, data.length / 1024), 0)} kB`;

async function pdf(doc: TrackDocument, options: Partial<PrintOptions>): Promise<{ data: Uint8Array<ArrayBuffer>; pages: number }> {
  const scene = buildScene(doc, { print: true, placementMarks: true });
  const { pages, problem } = planPrint(doc, scene, { ...DEFAULT_PRINT, ...options });
  if (problem) throw new Error(`${doc.title}: ${problem}`);
  const { bytes, skipped } = await pagesToPdf(pages, scene, { title: doc.title, date: MADE, assets: doc.assets });
  if (skipped > 0) throw new Error(`${doc.title}: ${skipped} things could not be put into the PDF.`);
  return { data: bytes, pages: pages.length };
}

async function make(template: Template): Promise<ReadyFile[]> {
  const doc = template.build();
  const [sheet, a4, a3] = await Promise.all([pdf(doc, { layout: 'sheet' }), pdf(doc, { layout: 'tiles', paperId: 'a4' }), pdf(doc, { layout: 'tiles', paperId: 'a3' })]);
  const outlines = exportDxfOutlines(doc);
  if (!outlines) throw new Error(`${doc.title}: the outlines could not be worked out.`);
  const list: Omit<ReadyFile, 'detail'>[] = [
    { name: `${template.id}.pdf`, label: `One sheet, ${doc.board.widthMm} × ${doc.board.heightMm} mm`, data: sheet.data },
    { name: `${template.id}-a4.pdf`, label: `${a4.pages} pages of A4`, data: a4.data },
    { name: `${template.id}-a3.pdf`, label: `${a3.pages} pages of A3`, data: a3.data },
    { name: `${template.id}.svg`, label: 'For Illustrator, Inkscape and Figma', data: exportSvg(doc) },
    { name: `${template.id}.dxf`, label: 'Outlines for vinyl cutters and CAD', data: outlines },
  ];
  return list.map((f) => ({ ...f, detail: `${f.name.slice(f.name.lastIndexOf('.') + 1).toUpperCase()}, ${sizeOf(f.data)}` }));
}

const made = new Map<string, Promise<ReadyFile[]>>();

export function filesOf(template: Template): Promise<ReadyFile[]> {
  let files = made.get(template.id);
  if (!files) {
    files = make(template);
    made.set(template.id, files);
  }
  return files;
}

export const allFiles = async (): Promise<ReadyFile[]> => (await Promise.all(TEMPLATES.map(filesOf))).flat();
