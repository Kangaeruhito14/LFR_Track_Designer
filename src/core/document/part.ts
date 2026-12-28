/**
 * Pieces of track that a person keeps, to use them again in any track.
 *
 * A part is a small track of its own. Its title is the name of the part, and its middle lies on the
 * origin. So it is stored, read and checked by the same code as every other track.
 */
import * as B from '../geometry/bounds';
import { moveBy } from '../geometry/transform';
import { boundsOfAll } from './bounds';
import { createDocument } from './create';
import { type IdSet, anchorOf, copyElements, groupElements, removeElements, transformElements } from './edit';
import { newId } from './ids';
import { elementIdOf, isVisible } from './paths';
import type { TrackDocument, TrackElement } from './types';

function unlocked(e: TrackElement): TrackElement {
  const { locked: _, ...rest } = e;
  return rest as TrackElement;
}

/**
 * Makes a part of what is selected, or null when none of it can stand on its own: a gap needs its line.
 * `left` counts what was left out for that reason.
 */
export function makePart(doc: TrackDocument, ids: IdSet, title: string): { part: TrackDocument; left: number } | null {
  const { elements, assets } = copyElements(doc, ids);
  const lines = new Set(elements.map((e) => e.id));
  const loose = elements.filter((e) => {
    const at = anchorOf(e);
    return at !== undefined && !lines.has(elementIdOf(at.pathId));
  });
  const unseen = elements.filter((e) => !isVisible(doc, e));
  const copy = { ...createDocument({ title }), id: newId('p'), layers: doc.layers, elements: elements.map(unlocked), assets };
  const bare = removeElements(copy, new Set([...loose, ...unseen].map((e) => e.id)));
  if (bare.elements.length === 0) return null;
  // What sits on a line follows it anyway. The rest becomes one group, so that the part moves as one piece.
  const part = groupElements(bare, new Set(bare.elements.filter((e) => !anchorOf(e)).map((e) => e.id)));
  const middle = B.center(boundsOfAll(part));
  const all = new Set(part.elements.map((e) => e.id));
  return { part: transformElements(part, all, moveBy(-Math.round(middle.x), -Math.round(middle.y))), left: loose.length };
}
