/** Short ways to build documents in tests. */
import { cleanParams, componentDef } from '@/core/components/catalog';
import { LAYER, createDocument } from '@/core/document/create';
import { addElements } from '@/core/document/edit';
import { anchorAt, findPath } from '@/core/document/paths';
import type {
  ComponentElement, MarkerElement, MarkerKind, PathElement, PropElement, SpanElement, TrackDocument, TrackElement,
} from '@/core/document/types';
import type { PathNode } from '@/core/geometry/path';

export const node = (id: string, x: number, y: number, extra: Partial<PathNode> = {}): PathNode => ({ id, x, y, ...extra });

export const path = (id: string, nodes: PathNode[], closed = false, extra: Partial<PathElement> = {}): PathElement => ({
  id, type: 'path', layerId: LAYER.track, shape: { nodes, closed }, cap: 'flat', join: 'sharp', ...extra,
});

/** A line through points given as [x, y] pairs. */
export const line = (id: string, points: [number, number][], closed = false, extra: Partial<PathElement> = {}): PathElement =>
  path(id, points.map(([x, y], i) => node(`n${i}`, x, y)), closed, extra);

export const component = (
  id: string, kind: string, x = 0, y = 0, params: Record<string, number> = {}, extra: Partial<ComponentElement> = {},
): ComponentElement => ({
  id, type: 'component', layerId: LAYER.track, kind, params: { ...cleanParams(componentDef(kind)!, params) }, x, y,
  rotation: 0, mirrored: false, join: 'sharp', ...extra,
});

export const marker = (
  doc: TrackDocument, id: string, kind: MarkerKind, pathId: string, s: number, extra: Partial<MarkerElement> = {},
): MarkerElement => ({
  id, type: 'marker', layerId: LAYER.markings, kind, place: { on: 'path', at: anchorAt(findPath(doc, pathId)!, s) },
  look: 'box', alongMm: 80, acrossMm: 80, offsetMm: 0, color: 'line', ...extra,
});

export const gap = (doc: TrackDocument, id: string, pathId: string, s: number, lengthMm = 40): SpanElement => ({
  id, type: 'span', layerId: LAYER.track, kind: 'gap', at: anchorAt(findPath(doc, pathId)!, s), lengthMm,
});

export const prop = (
  doc: TrackDocument, id: string, kind: PropElement['kind'], pathId: string, s: number, extra: Partial<PropElement> = {},
): PropElement => ({
  id, type: 'prop', layerId: LAYER.props, kind, place: { on: 'path', at: anchorAt(findPath(doc, pathId)!, s) },
  alongMm: 300, acrossMm: 200, heightMm: 80, offsetMm: 0, ...extra,
});

export const board = (widthMm = 3000, heightMm = 2000): TrackDocument => createDocument({ widthMm, heightMm });

export const withElements = (doc: TrackDocument, ...elements: TrackElement[]): TrackDocument => addElements(doc, elements);

/** Adds things that need the document they go into, such as markers on a line. */
export const add = (doc: TrackDocument, ...makers: ((doc: TrackDocument) => TrackElement)[]): TrackDocument =>
  makers.reduce((d, make) => addElements(d, [make(d)]), doc);
