/** Files made for other people and other programs: PDF, PNG, SVG, DXF and CSV. */
import type { TrackDocument } from '@/core/document/types';
import { exportCsv } from '@/core/export/csv';
import { exportDxf } from '@/core/export/dxf';
import { pagesToPdf } from '@/core/export/pdf';
import { exportSvg } from '@/core/export/svg';
import type { Page } from '@/core/print/page';
import { buildScene } from '@/core/scene/build';
import type { Scene } from '@/core/scene/nodes';
import { download, fileName } from '@/platform/files';
import { browserPdfHelpers } from '@/platform/pdf-helpers';
import { scenePng } from '@/platform/png';
import { countOf } from '../state/elements';
import { textOf } from '../state/autosave';
import { say } from '../state/store';

/** Lets the page draw itself and answer clicks in the middle of long work. */
const breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** Thrown to stop long work the person has cancelled. */
export class Stopped extends Error {}

export interface Job {
  readonly onProgress?: (share: number) => void;
  /** Checked now and then. */
  readonly stopped?: () => boolean;
}

/** Runs a job and says what went wrong. True when the file was made. */
async function attempt(work: () => Promise<void>): Promise<boolean> {
  try {
    await work();
    return true;
  } catch (error) {
    if (!(error instanceof Stopped)) say(textOf(error), 'bad');
    return false;
  }
}

const titleWith = (doc: TrackDocument, what?: string): string => (what ? `${doc.title} ${what}` : doc.title);

/** `what` is added to the file name, for example "checks". */
export const downloadPdf = (doc: TrackDocument, pages: readonly Page[], what?: string, scene?: Scene, job: Job = {}): Promise<boolean> =>
  attempt(async () => {
    const shown = scene ?? buildScene(doc, { print: true });
    const { bytes, skipped } = await pagesToPdf(pages, shown, {
      title: doc.title, author: doc.titleBlock.designer || undefined, date: new Date(), assets: doc.assets, helpers: browserPdfHelpers,
      async onPage(done, total) {
        if (job.stopped?.()) throw new Stopped();
        job.onProgress?.(done / total);
        if (done % 4 === 0) await breathe();
      },
    });
    download(bytes, fileName(titleWith(doc, what), 'pdf'), 'application/pdf');
    if (skipped > 0) say(`${countOf(skipped, 'picture or text', 'pictures or texts')} could not be put into the PDF. Check it before you print.`, 'bad');
  });

export const downloadPng = (doc: TrackDocument, options: { dpi: number; transparent: boolean }, job: Job = {}): Promise<boolean> =>
  attempt(async () => {
    const png = await scenePng(buildScene(doc, { print: true }), {
      ...options, assets: doc.assets,
      onProgress(share) {
        if (job.stopped?.()) throw new Stopped();
        job.onProgress?.(share);
      },
    });
    download(png, fileName(doc.title, 'png'), 'image/png');
  });

export const downloadSvg = (doc: TrackDocument, options: { transparent: boolean; placementMarks: boolean }): void =>
  download(exportSvg(doc, options), fileName(doc.title, 'svg'), 'image/svg+xml');

export const downloadDxf = (doc: TrackDocument, straight: boolean): void =>
  download(exportDxf(doc, { straight }), fileName(doc.title, 'dxf'), 'application/dxf');

export function downloadRoute(doc: TrackDocument, stepMm: number): boolean {
  const csv = exportCsv(doc, stepMm);
  if (!csv) {
    say('There is no route from start to finish yet, so there is nothing to put into the table.', 'bad');
    return false;
  }
  download(csv, fileName(titleWith(doc, 'route'), 'csv'), 'text/csv');
  return true;
}
