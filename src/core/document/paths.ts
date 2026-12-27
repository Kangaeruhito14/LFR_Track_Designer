/**
 * Finding lines and places on them.
 *
 * A line is either a path element or one of the lines of a component. Everything that measures,
 * draws or attaches to a line goes through here, so both kinds behave the same.
 */
import { componentShapes } from '../components/place';
import {
  type PathShape, type Polyline, type ResolvedPath, anchorToS, flattenPath, pointAtS, resolvePath, sToAnchor,
} from '../geometry/path';
import { type Vec, addScaled, angleOf, fromAngle, right, scale, toRad } from '../geometry/vec';
import type {
  ComponentElement, Dash, Id, LineCap, LineJoin, PathAnchor, PathElement, Placement, TrackDocument, TrackElement,
} from './types';

export interface TrackPath {
  /** The element id, or `<element id>/<n>` for a line of a component. */
  readonly id: Id;
  readonly elementId: Id;
  readonly layerId: Id;
  readonly shape: PathShape;
  readonly path: ResolvedPath;
  readonly poly: Polyline;
  readonly widthMm: number;
  readonly cap: LineCap;
  readonly join: LineJoin;
  readonly dash?: Dash;
}

const cache = new WeakMap<TrackElement, { widthMm: number; paths: TrackPath[] }>();

/** The lines of one element, in board coordinates. */
export function pathsOf(element: PathElement | ComponentElement, defaultWidthMm: number): TrackPath[] {
  const widthMm = element.widthMm ?? defaultWidthMm;
  const known = cache.get(element);
  if (known && known.widthMm === widthMm) return known.paths;

  const shapes = element.type === 'path' ? [element.shape] : componentShapes(element);
  const paths = shapes.map((shape, i): TrackPath => {
    const path = resolvePath(shape);
    return {
      id: element.type === 'path' ? element.id : `${element.id}/${i}`,
      elementId: element.id,
      layerId: element.layerId,
      shape,
      path,
      poly: flattenPath(path),
      widthMm,
      cap: element.type === 'path' ? element.cap : 'flat',
      join: element.join,
      dash: element.type === 'path' ? element.dash : undefined,
    };
  });
  cache.set(element, { widthMm, paths });
  return paths;
}

/** Hidden elements and hidden layers are left out of drawings, checks and exports alike. */
export function isVisible(doc: TrackDocument, element: TrackElement): boolean {
  return !element.hidden && (doc.layers.find((l) => l.id === element.layerId)?.visible ?? true);
}

const visiblePaths = new WeakMap<TrackDocument, TrackPath[]>();

/** Every visible line of the document. */
export function trackPaths(doc: TrackDocument): TrackPath[] {
  let paths = visiblePaths.get(doc);
  if (!paths) {
    paths = doc.elements.flatMap((e) =>
      (e.type === 'path' || e.type === 'component') && isVisible(doc, e) ? pathsOf(e, doc.line.widthMm) : [],
    );
    visiblePaths.set(doc, paths);
  }
  return paths;
}

/** Looks up a line by id, visible or not. */
export function findPath(doc: TrackDocument, pathId: Id): TrackPath | undefined {
  const elementId = elementIdOf(pathId);
  const element = doc.elements.find((e) => e.id === elementId);
  if (!element || (element.type !== 'path' && element.type !== 'component')) return undefined;
  return pathsOf(element, doc.line.widthMm).find((p) => p.id === pathId);
}

/** The element a line belongs to. */
export const elementIdOf = (pathId: Id): Id => pathId.split('/')[0];

export interface AnchorPoint {
  readonly path: TrackPath;
  readonly s: number;
  readonly point: Vec;
  readonly tangent: Vec;
}

/** Where an attachment is now, or null when its line no longer exists. */
export function resolveAnchor(doc: TrackDocument, anchor: PathAnchor): AnchorPoint | null {
  const path = findPath(doc, anchor.pathId);
  if (!path || path.path.pieces.length === 0) return null;
  const s = anchorToS(path.shape, anchor);
  const { point, tangent } = pointAtS(path.path, s);
  return { path, s, point, tangent };
}

export function anchorAt(path: TrackPath, s: number): PathAnchor {
  return { pathId: path.id, ...sToAnchor(path.shape, s) };
}

export interface Pose {
  readonly point: Vec;
  /** Direction of travel, unit length. */
  readonly heading: Vec;
  readonly angleDeg: number;
  /** Present when the thing is attached to a line. */
  readonly on?: AnchorPoint;
}

/** Centre and direction of a marker or prop. A positive offset is to the right of travel. */
export function poseOf(
  doc: TrackDocument,
  item: { readonly place: Placement; readonly offsetMm: number; readonly reversed?: boolean },
): Pose | null {
  if (item.place.on === 'board') {
    const heading = fromAngle(toRad(item.place.rotation));
    return { point: { x: item.place.x, y: item.place.y }, heading, angleDeg: item.place.rotation };
  }
  const on = resolveAnchor(doc, item.place.at);
  if (!on) return null;
  const heading = item.reversed ? scale(on.tangent, -1) : on.tangent;
  return {
    point: addScaled(on.point, right(heading), item.offsetMm),
    heading,
    angleDeg: (angleOf(heading) * 180) / Math.PI,
    on,
  };
}
