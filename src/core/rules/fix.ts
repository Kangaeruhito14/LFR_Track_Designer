/** Carries out the repairs that findings offer. */
import { LAYER } from '../document/create';
import { addElements, changeElement, elementById } from '../document/edit';
import { newId } from '../document/ids';
import { markerPreset } from '../document/presets';
import { anchorAt, trackPaths } from '../document/paths';
import type { MarkerElement, TrackDocument } from '../document/types';
import { patchNode } from '../geometry/shape';
import { findRoute } from '../topology/route';
import { contextOf } from './checks/check';
import { cornerMarkers } from './checks/marks';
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
    case 'corner-markers':
      return addCornerMarkers(doc);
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

/** Puts a marker on the left of the line at every change of bend that has none yet. */
export function addCornerMarkers(doc: TrackDocument): TrackDocument {
  const layerId = elementLayer(doc);
  return addElements(doc, cornerMarkers(contextOf(doc, [])).missing.map(({ path, s, forward }): MarkerElement => {
    const { name: _, hint: __, ...look } = markerPreset('corner', path.widthMm);
    return {
      id: newId('e'), type: 'marker', layerId, kind: 'corner', place: { on: 'path', at: anchorAt(path, s) }, ...look,
      ...(forward ? {} : { reversed: true }),
    };
  }));
}

const elementLayer = (doc: TrackDocument): string =>
  (doc.layers.find((l) => l.id === LAYER.markings) ?? doc.layers[doc.layers.length - 1]).id;

export const canFix = (doc: TrackDocument, fix: Fix): boolean =>
  !('pathId' in fix) || !elementById(doc, fix.pathId)?.locked;

/** What the button for a repair says. */
export const FIX_LABEL: Readonly<Record<Fix['kind'], string>> = {
  'snap-end': 'Close the gap',
  'use-turns': 'Use this way',
  'add-marker': 'Add it',
  'fit-corner': 'Use the largest radius that fits',
  'corner-markers': 'Add all missing markers',
};
