/**
 * Can this track be opened again? The loader refuses or leaves out what goes beyond its limits, so the
 * editor must not let a track grow past them.
 */
import { componentShapes } from '../components/place';
import { flattenPath, resolvePath } from '../geometry/path';
import { LIMITS } from './parse';
import type { TrackDocument, TrackElement } from './types';

interface Size {
  readonly nodes: number;
  readonly lengthMm: number;
  /** Points it takes to draw the curves. */
  readonly points: number;
}

const sizes = new WeakMap<TrackElement, Size>();

function sizeOf(e: TrackElement): Size {
  let size = sizes.get(e);
  if (!size) {
    const shapes = e.type === 'path' ? [e.shape] : e.type === 'zone' ? [e.outline] : e.type === 'component' ? componentShapes(e) : [];
    const paths = shapes.map(resolvePath);
    size = {
      // The points of a part from the library are not stored. They are made from its few numbers.
      nodes: e.type === 'component' ? 0 : shapes.reduce((sum, s) => sum + s.nodes.length, 0),
      lengthMm: paths.reduce((sum, p) => sum + p.length, 0),
      points: paths.reduce((sum, p) => sum + flattenPath(p).points.length, 0),
    };
    sizes.set(e, size);
  }
  return size;
}

const most = (n: number): string => n.toLocaleString('en');

/** What a track has too much of, in words, or null when it can be stored and opened again. */
export function tooMuch(doc: TrackDocument): string | null {
  if (doc.elements.length > LIMITS.elements) return `A track can have at most ${most(LIMITS.elements)} things on it.`;
  if (doc.layers.length > LIMITS.layers) return `A track can have at most ${LIMITS.layers} layers.`;
  if (doc.guides.length > LIMITS.guides) return `A track can have at most ${LIMITS.guides} guides.`;
  let [nodes, lengthMm, points] = [0, 0, 0];
  for (const e of doc.elements) {
    const size = sizeOf(e);
    if (size.nodes > LIMITS.nodesPerPath) return `One line can have at most ${most(LIMITS.nodesPerPath)} points.`;
    nodes += size.nodes;
    lengthMm += size.lengthMm;
    points += size.points;
  }
  if (nodes > LIMITS.nodesInTotal) return `All lines together can have at most ${most(LIMITS.nodesInTotal)} points.`;
  if (lengthMm > LIMITS.lengthInTotalMm) return `All lines together can be at most ${most(LIMITS.lengthInTotalMm / 1000)} m long.`;
  if (points > LIMITS.curvePoints) return 'The curves have more detail than the studio can handle.';
  const bytes = Object.values(doc.assets).reduce((sum, a) => sum + a.data.length * 0.75, 0);
  return bytes > LIMITS.assetsInTotalBytes ? `The pictures on a track can be at most ${LIMITS.assetsInTotalBytes / 1e6} MB together.` : null;
}
