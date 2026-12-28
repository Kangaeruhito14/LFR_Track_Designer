/** Everything a person can choose before printing. */

/**
 * Four ways to print the same track:
 *   sheet     one page as large as the board, for a print shop
 *   strips    long strips as wide as a roll of paper, vinyl or banner
 *   tiles     ordinary paper, to be glued together
 *   overview  the whole track made small, for notes and for judges
 */
export type PrintLayout = 'sheet' | 'strips' | 'tiles' | 'overview';

export interface PaperSize {
  readonly id: string;
  readonly label: string;
  /** Upright. */
  readonly widthMm: number;
  readonly heightMm: number;
}

export const PAPERS: readonly PaperSize[] = [
  { id: 'a4', label: 'A4', widthMm: 210, heightMm: 297 },
  { id: 'a3', label: 'A3', widthMm: 297, heightMm: 420 },
  { id: 'a2', label: 'A2', widthMm: 420, heightMm: 594 },
  { id: 'a1', label: 'A1', widthMm: 594, heightMm: 841 },
  { id: 'a0', label: 'A0', widthMm: 841, heightMm: 1189 },
  { id: 'letter', label: 'Letter', widthMm: 215.9, heightMm: 279.4 },
  { id: 'legal', label: 'Legal', widthMm: 215.9, heightMm: 355.6 },
  { id: 'tabloid', label: 'Tabloid', widthMm: 279.4, heightMm: 431.8 },
];

export const paperById = (id: string): PaperSize => PAPERS.find((p) => p.id === id) ?? PAPERS[0];

export const ROLLS: readonly { readonly label: string; readonly widthMm: number }[] = [
  { label: '610 mm (24 in)', widthMm: 610 },
  { label: '914 mm (36 in)', widthMm: 914 },
  { label: '1067 mm (42 in)', widthMm: 1067 },
  { label: '1270 mm (50 in)', widthMm: 1270 },
  { label: '1524 mm (5 ft)', widthMm: 1524 },
  { label: '1830 mm (6 ft)', widthMm: 1830 },
  { label: '2440 mm (8 ft)', widthMm: 2440 },
  { label: '3048 mm (10 ft)', widthMm: 3048 },
];

export interface PrintOptions {
  readonly layout: PrintLayout;
  readonly paperId: string;
  readonly orientation: 'auto' | 'portrait' | 'landscape';
  /** For 'strips'. */
  readonly rollMm: number;
  /** Unprinted edge of the paper. Most office printers need at least 5 mm. */
  readonly marginMm: number;
  /** How far neighbouring pages show the same part of the track. */
  readonly overlapMm: number;
  /** For 'sheet': extra board colour around the track, to be cut off. */
  readonly bleedMm: number;
  /** For 'sheet': short lines outside the corners that show where to cut. The page grows by the room they need. */
  readonly cuttingMarks: boolean;
  /** For 'tiles' and 'strips': page names and alignment crosses. */
  readonly marks: boolean;
  /** For 'tiles' and 'strips': a first page that shows how the pages fit together. */
  readonly map: boolean;
  readonly skipBlank: boolean;
  /** Thin grey corners where obstacles, bridges and ramps go. */
  readonly placementMarks: boolean;
}

export const DEFAULT_PRINT: PrintOptions = {
  layout: 'sheet', paperId: 'a4', orientation: 'auto', rollMm: 1524, marginMm: 8, overlapMm: 10, bleedMm: 0,
  cuttingMarks: false, marks: true, map: true, skipBlank: true, placementMarks: true,
};

/** Smallest and largest value of each number. */
export const PRINT_LIMITS = { marginMm: [0, 50], overlapMm: [0, 100], bleedMm: [0, 200], rollMm: [200, 6000] } as const;
