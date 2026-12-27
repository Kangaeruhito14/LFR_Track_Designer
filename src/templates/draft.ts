/**
 * Writes a track in code the way a person draws one: corner by corner, each with its radius, then
 * the things that sit on the line. Places on a line are given as a point near it.
 */
import { cleanParams, componentDef } from '@/core/components/catalog';
import { LAYER, createDocument } from '@/core/document/create';
import { addElements } from '@/core/document/edit';
import { anchorAt, findPath } from '@/core/document/paths';
import { PROP_PRESETS, markerPreset } from '@/core/document/presets';
import type {
  ComponentElement, MarkerElement, MarkerKind, PathElement, Placement, PropElement, PropKind, SpanElement, SpanKind, TextElement, TrackDocument,
  Turn, ZoneElement,
} from '@/core/document/types';
import { makeNode, nearestOnPath } from '@/core/geometry/path';
import { setTurn } from '@/core/topology/route';

/** x, y, and the radius of the corner there. */
export type Corner = readonly [x: number, y: number, radius?: number];
/** A distance along the line in mm, or a point on or near it. */
export type Along = number | readonly [x: number, y: number];

export class Draft {
  doc: TrackDocument;
  private count = 0;

  constructor(title: string, widthMm: number, heightMm: number, change: Partial<TrackDocument> = {}) {
    this.doc = { ...createDocument({ title, widthMm, heightMm }), ...change };
  }

  private id = (): string => `x${this.count++}`;

  private shape = (corners: readonly Corner[], closed: boolean) =>
    ({ closed, nodes: corners.map(([x, y, radius], i) => makeNode({ id: `n${i}`, x, y, radius })) });

  line(id: string, corners: readonly Corner[], closed = false, extra: Partial<PathElement> = {}): this {
    this.doc = addElements(this.doc, [{
      id, type: 'path', layerId: LAYER.track, shape: this.shape(corners, closed), cap: 'flat', join: 'sharp', ...extra,
    }]);
    return this;
  }

  part(id: string, kind: string, x: number, y: number, params: Record<string, number> = {}, extra: Partial<ComponentElement> = {}): this {
    const def = componentDef(kind);
    if (!def) throw new Error(`There is no component called ${kind}.`);
    this.doc = addElements(this.doc, [{
      id, type: 'component', layerId: LAYER.track, kind, params: cleanParams(def, params), x, y, rotation: 0, mirrored: false, join: 'sharp', ...extra,
    }]);
    return this;
  }

  private on(pathId: string, along: Along): Placement & { on: 'path' } {
    const path = findPath(this.doc, pathId);
    if (!path) throw new Error(`There is no line called ${pathId}.`);
    const s = typeof along === 'number' ? along : nearestOnPath(path.path, { x: along[0], y: along[1] })!.s;
    return { on: 'path', at: anchorAt(path, s) };
  }

  mark(kind: MarkerKind, pathId: string, along: Along, extra: Partial<MarkerElement> = {}): this {
    const { name: _, hint: __, ...look } = markerPreset(kind, this.doc.line.widthMm);
    this.doc = addElements(this.doc, [{ id: this.id(), type: 'marker', layerId: LAYER.markings, kind, place: this.on(pathId, along), ...look, ...extra }]);
    return this;
  }

  span(kind: SpanKind, pathId: string, along: Along, lengthMm: number, extra: Partial<SpanElement> = {}): this {
    this.doc = addElements(this.doc, [{ id: this.id(), type: 'span', layerId: LAYER.track, kind, at: this.on(pathId, along).at, lengthMm, ...extra }]);
    return this;
  }

  prop(kind: PropKind, pathId: string, along: Along, extra: Partial<PropElement> = {}): this {
    const { alongMm, acrossMm, heightMm } = PROP_PRESETS[kind];
    this.doc = addElements(this.doc, [{
      id: this.id(), type: 'prop', layerId: LAYER.props, kind, place: this.on(pathId, along), alongMm, acrossMm, heightMm, offsetMm: 0, ...extra,
    }]);
    return this;
  }

  area(corners: readonly Corner[], extra: Partial<ZoneElement> = {}): this {
    this.doc = addElements(this.doc, [{
      id: this.id(), type: 'zone', layerId: LAYER.track, outline: this.shape(corners, true), fill: 'line', flipsLine: true, ...extra,
    }]);
    return this;
  }

  text(text: string, x: number, y: number, sizeMm: number, extra: Partial<TextElement> = {}): this {
    this.doc = addElements(this.doc, [{
      id: this.id(), type: 'text', layerId: LAYER.markings, x, y, rotation: 0, text, sizeMm, align: 'middle', bold: true, color: 'line', ...extra,
    }]);
    return this;
  }

  /** Which way to go where the robot arrives at a junction. `forward`: along the direction the line was drawn. */
  turn(pathId: string, along: Along, turn: Turn, forward = true): this {
    const path = findPath(this.doc, pathId)!;
    const s = typeof along === 'number' ? along : nearestOnPath(path.path, { x: along[0], y: along[1] })!.s;
    this.doc = setTurn(this.doc, { pathId, s, forward }, turn);
    return this;
  }
}
