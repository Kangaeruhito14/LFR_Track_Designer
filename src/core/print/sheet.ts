/** One page as large as the board, for a print shop. */
import type { TrackDocument } from '../document/types';
import * as B from '../geometry/bounds';
import type { SceneNode } from '../scene/nodes';
import { INK, block, rule } from './marks';
import type { PrintOptions } from './options';
import type { Page } from './page';

/** Room for cutting ticks outside the bleed. */
const TICK_ROOM = 12;

export function sheetPage(doc: TrackDocument, options: PrintOptions): Page {
  const { widthMm: W, heightMm: H, color } = doc.board;
  const b = options.bleedMm;
  const ticks = options.marks && b > 0;
  const edge = b + (ticks ? TICK_ROOM : 0);
  const marks: SceneNode[] = [];
  if (b > 0 && color !== '#ffffff') {
    // The board colour runs past the edge, so a slightly crooked cut leaves no white rim.
    const o = edge - b;
    marks.push(
      block(o, o, W + 2 * b, b, color), block(o, edge + H, W + 2 * b, b, color),
      block(o, edge, b, H, color), block(edge + W, edge, b, H, color),
    );
  }
  if (ticks) {
    for (const x of [edge, edge + W]) {
      for (const y of [edge, edge + H]) {
        const [sx, sy] = [x === edge ? -1 : 1, y === edge ? -1 : 1];
        marks.push(
          rule({ x: x + sx * (b + 2), y }, { x: x + sx * (b + 11), y }, 0.25, INK),
          rule({ x, y: y + sy * (b + 2) }, { x, y: y + sy * (b + 11) }, 0.25, INK),
        );
      }
    }
  }
  return {
    widthMm: W + 2 * edge, heightMm: H + 2 * edge, label: 'Full size', marks,
    view: { area: B.rect(0, 0, W, H), x: edge, y: edge, scale: 1 },
    trim: { area: B.rect(edge, edge, W, H), bleedMm: b },
  };
}
