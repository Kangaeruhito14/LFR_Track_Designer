/** Carries out the repairs that findings offer. */
import { LAYER } from '../document/create';
import { addElements, changeElement, elementById } from '../document/edit';
import { newId } from '../document/ids';
import { anchorAt, trackPaths } from '../document/paths';
import type { MarkerElement, TrackDocument } from '../document/types';
import { patchNode } from '../geometry/shape';
import { findRoute } from '../topology/route';
import type { Fix } from './types';

export function applyFix(doc: TrackDocument, fix: Fix): TrackDocument {
  switch (fix.kind) {
    case 'use-turns':
      return { ...doc, route: { turns: fix.turns } };
    case 'snap-end':
      return changeElement(doc, fix.pathId, (e) => {
        if (e.type !== 'path') return e;
        const node = e.shape.nodes[fix.side === 'start' ? 0 : e.shape.nodes.length - 1];
        return { ...e, shape: patchNode(e.shape, node.id, { x: fix.to.x, y: fix.to.y }) };
      });
    case 'fit-corner':
      return changeElement(doc, fix.pathId, (e) =>
        e.type === 'path' ? { ...e, shape: patchNode(e.shape, fix.nodeId, { radius: fix.radius }) } : e);
    case 'add-marker':
      return addMarker(doc, fix.marker);
  }
}

/** Puts a start on the first line, or a finish where the route ends. */
function addMarker(doc: TrackDocument, kind: 'start' | 'finish'): TrackDocument {
  const paths = trackPaths(doc);
  if (paths.length === 0) return doc;
  let path = paths[0];
  let s = 0;
  if (kind === 'finish') {
    const last = findRoute(doc).legs.at(-1);
    path = paths.find((p) => p.id === last?.pathId) ?? path;
    s = last ? last.to : path.path.length;
  }
  const size = Math.max(60, path.widthMm * 4);
  const marker: MarkerElement = {
    id: newId('e'), type: 'marker', layerId: elementLayer(doc), kind, place: { on: 'path', at: anchorAt(path, s) }, look: 'box',
    alongMm: size, acrossMm: size, offsetMm: 0, color: 'line',
  };
  return addElements(doc, [marker]);
}

const elementLayer = (doc: TrackDocument): string =>
  (doc.layers.find((l) => l.id === LAYER.markings) ?? doc.layers[doc.layers.length - 1]).id;

export const canFix = (doc: TrackDocument, fix: Fix): boolean =>
  fix.kind === 'use-turns' || fix.kind === 'add-marker' || !elementById(doc, fix.pathId)?.locked;
