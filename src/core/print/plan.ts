/** Turns a track and the print options into a list of pages. */
import type { TrackDocument } from '../document/types';
import type { Scene } from '../scene/nodes';
import { type Grid, gridOn, inkedCells } from './grid';
import { type PrintOptions, paperById } from './options';
import { overviewPage } from './overview';
import type { Page } from './page';
import { sheetPage } from './sheet';
import { tilePages } from './tiles';

/** More pages than this are a mistake, and would keep the browser busy for minutes. */
export const MOST_PAGES = 600;

export interface PrintPlan {
  readonly pages: readonly Page[];
  readonly rows: number;
  readonly cols: number;
  /** Pages left out because nothing is on them. */
  readonly blank: number;
  /** Set when the plan is impossible. Then there are no pages. */
  readonly problem?: string;
}

const single = (page: Page): PrintPlan => ({ pages: [page], rows: 1, cols: 1, blank: 0 });
const impossible = (problem: string): PrintPlan => ({ pages: [], rows: 0, cols: 0, blank: 0, problem });

const pagesIn = (g: Grid | null): number => (g ? g.rows * g.cols : Infinity);

/** `scene` is the board as it prints: `buildScene(doc, { print: true, placementMarks })`. */
export function planPrint(doc: TrackDocument, scene: Scene, options: PrintOptions): PrintPlan {
  const { board } = doc;
  const paper = paperById(options.paperId);
  if (options.layout === 'sheet') return single(sheetPage(doc, options));
  if (options.layout === 'overview') return single(overviewPage(doc, paper, options.orientation));

  // Try both directions, and take the one that needs fewer pages.
  const [upright, lying] = options.layout === 'strips'
    ? [gridOn(board, options.rollMm, board.heightMm + 2 * options.marginMm, options), gridOn(board, board.widthMm + 2 * options.marginMm, options.rollMm, options)]
    : [gridOn(board, paper.widthMm, paper.heightMm, options), gridOn(board, paper.heightMm, paper.widthMm, options)];
  const auto = options.layout === 'strips' || options.orientation === 'auto';
  const grid = auto ? (pagesIn(lying) < pagesIn(upright) ? lying : upright) : options.orientation === 'portrait' ? upright : lying;

  if (!grid) return impossible('Margins and overlap leave no room on this paper. Make them smaller, or choose larger paper.');
  if (pagesIn(grid) > MOST_PAGES) return impossible(`This would take ${pagesIn(grid)} pages. Choose larger paper, or print on a roll.`);

  const used = options.skipBlank ? inkedCells(grid, scene) : Array.from({ length: grid.rows }, () => new Array<boolean>(grid.cols).fill(true));
  const shown = used.flat().filter(Boolean).length;
  if (shown === 0) return impossible('There is nothing to print yet.');
  return { pages: tilePages(doc, grid, used, options), rows: grid.rows, cols: grid.cols, blank: grid.rows * grid.cols - shown };
}
