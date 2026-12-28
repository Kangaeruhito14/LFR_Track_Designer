/**
 * From document to picture.
 *
 * Things are painted in a fixed order, whatever order they were drawn in: areas and photos, lines,
 * light line on dark blocks, markers, text, objects, measurements. That way a marker can never slip
 * under a line and spoil a print. Within one step, the order of layers and elements decides.
 */
import type { ElementOf, ElementType, TrackDocument, TrackElement } from '../document/types';
import { isVisible, pathsOf } from '../document/paths';
import * as B from '../geometry/bounds';
import { resolvePath } from '../geometry/path';
import { invertedShapes, lineShapes } from './lines';
import { dimensionNodes, inkColor, markerNodes, textNode } from './marks';
import type { Contour, Scene, SceneNode, ShapeNode } from './nodes';
import { placementNodes, propNodes } from './props';

export interface SceneOptions {
  /** Leave out layers that do not print, and show objects only as placement marks. */
  readonly print?: boolean;
  /** With `print`: draw the placement marks. On unless set to false. */
  readonly placementMarks?: boolean;
}

/** Whether anything stands on the track that leaves a placement mark on the print. */
export const hasObjects = (doc: TrackDocument): boolean => doc.elements.some((e) => e.type === 'prop' && isVisible(doc, e));

export function buildScene(doc: TrackDocument, options: SceneOptions = {}): Scene {
  const prints = new Map(doc.layers.map((l, i) => [l.id, { prints: l.prints, order: i }]));
  const shown = doc.elements
    .filter((e) => isVisible(doc, e))
    .map((e, i) => ({ e, i, layer: prints.get(e.layerId)?.order ?? 0 }))
    .sort((a, b) => a.layer - b.layer || a.i - b.i)
    .map(({ e }) => e);
  // Objects leave their marks even when their layer does not print. That is what the marks are for.
  const inked = options.print ? shown.filter((e) => prints.get(e.layerId)?.prints ?? true) : shown;

  const nodes: SceneNode[] = [];
  const all = <T extends ElementType>(from: readonly TrackElement[], ...types: T[]) =>
    from.filter((e): e is ElementOf<T> => (types as ElementType[]).includes(e.type));
  const paths = all(inked, 'path', 'component').flatMap((e) => pathsOf(e, doc.line.widthMm));

  for (const e of all(inked, 'zone', 'image')) {
    if (e.type === 'zone') {
      if (!e.flipsLine) nodes.push({ kind: 'shape', id: e.id, contours: [outlineOf(e.outline)], fill: inkColor(doc, e.fill) });
    } else if (Object.hasOwn(doc.assets, e.assetId)) {
      const { id, assetId, x, y, widthMm, heightMm, rotation, mirrored, opacity } = e;
      nodes.push({ kind: 'image', id, assetId, x, y, widthMm, heightMm, rotation, mirrored, opacity });
    }
  }

  for (const p of paths) nodes.push(...lineShapes(doc, p, doc.line.color));

  for (const zone of all(inked, 'zone')) {
    if (!zone.flipsLine) continue;
    const outline = outlineOf(zone.outline);
    const area = resolvePath(zone.outline).bounds;
    const inside: ShapeNode[] = paths
      .filter((p) => B.overlaps(B.expand(p.path.bounds, p.widthMm), area))
      .flatMap((p) => lineShapes(doc, p, doc.board.color));
    nodes.push({ kind: 'shape', id: zone.id, contours: [outline], fill: inkColor(doc, zone.fill) });
    if (inside.length > 0) nodes.push({ kind: 'clip', id: zone.id, outline, children: inside });
  }
  for (const p of paths) nodes.push(...invertedShapes(doc, p));

  for (const m of all(inked, 'marker')) nodes.push(...markerNodes(doc, m));
  for (const t of all(inked, 'text')) nodes.push(textNode(doc, t));
  for (const prop of all(shown, 'prop')) {
    if (!options.print) nodes.push(...propNodes(doc, prop));
    else if (options.placementMarks !== false) nodes.push(...placementNodes(doc, prop));
  }
  for (const d of all(inked, 'dimension')) nodes.push(...dimensionNodes(doc, d));

  return { widthMm: doc.board.widthMm, heightMm: doc.board.heightMm, background: doc.board.color, nodes };
}

/** A zone is always a closed area, even when its outline was left open. */
const outlineOf = (shape: Parameters<typeof resolvePath>[0]): Contour =>
  ({ segs: resolvePath(shape).pieces.map((p) => p.seg), closed: true });
