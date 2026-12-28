/** Makes new elements, and says what an element is called. */
import { cleanParams, componentDef } from '../components/catalog';
import type { PathShape } from '../geometry/path';
import { LAYER } from './create';
import { newId } from './ids';
import { DEFAULT_BAND_MM, DEFAULT_DASH, MARKER_PRESETS, PROP_PRESETS, markerPreset } from './presets';
import type {
  ComponentElement, ElementType, Id, MarkerElement, MarkerKind, PathAnchor, PathElement, Placement, PropElement, PropKind, SpanElement, SpanKind, TextElement,
  TrackDocument, TrackElement, ZoneElement,
} from './types';

/** Something from the library, before it is placed. */
export type Item =
  | { readonly type: 'component'; readonly kind: string }
  | { readonly type: 'marker'; readonly kind: MarkerKind }
  | { readonly type: 'span'; readonly kind: SpanKind }
  | { readonly type: 'prop'; readonly kind: PropKind }
  /** A part of the person's own, see part.ts. `kind` is its id. */
  | { readonly type: 'own'; readonly kind: Id; readonly part: TrackDocument };

const HOME: Readonly<Record<ElementType, string>> = {
  path: LAYER.track, component: LAYER.track, span: LAYER.track, zone: LAYER.track,
  marker: LAYER.markings, text: LAYER.markings, image: LAYER.markings, prop: LAYER.props, dimension: LAYER.notes,
};

/** The layer a new element goes to. */
export function layerFor(doc: TrackDocument, type: ElementType): Id {
  const home = doc.layers.find((l) => l.id === HOME[type]);
  return (home ?? doc.layers[doc.layers.length - 1]).id;
}

export const SPAN_NAME: Readonly<Record<SpanKind, string>> = { gap: 'Gap', dash: 'Dashes', invert: 'Inverted stretch', width: 'Different width' };
export const SPAN_HINT: Readonly<Record<SpanKind, string>> = {
  gap: 'The line stops and goes on after a set distance', dash: 'A stretch of short pieces', invert: 'Light line on a dark block', width: 'A thicker or thinner stretch',
};

export const makeLine = (doc: TrackDocument, shape: PathShape): PathElement =>
  ({ id: newId('e'), type: 'path', layerId: layerFor(doc, 'path'), shape, cap: 'flat', join: 'sharp' });

export function makeComponent(doc: TrackDocument, kind: string, x: number, y: number, extra: Partial<ComponentElement> = {}): ComponentElement {
  const def = componentDef(kind)!;
  return {
    id: newId('e'), type: 'component', layerId: layerFor(doc, 'component'), kind, params: cleanParams(def, {}), x, y, rotation: 0, mirrored: false, join: 'sharp', ...extra,
  };
}

export function makeSpan(doc: TrackDocument, kind: SpanKind, at: PathAnchor): SpanElement {
  const base = { id: newId('e'), type: 'span' as const, layerId: layerFor(doc, 'span'), kind, at };
  if (kind === 'gap') return { ...base, lengthMm: 50 };
  if (kind === 'dash') return { ...base, lengthMm: 220, dash: DEFAULT_DASH };
  if (kind === 'invert') return { ...base, lengthMm: 300, bandMm: DEFAULT_BAND_MM * 1.5 };
  return { ...base, lengthMm: 200, widthMm: Math.round(doc.line.widthMm * 1.75) };
}

export function makeMarker(doc: TrackDocument, kind: MarkerElement['kind'], place: Placement): MarkerElement {
  const { name: _name, hint: _hint, ...look } = markerPreset(kind, doc.line.widthMm);
  return { id: newId('e'), type: 'marker', layerId: layerFor(doc, 'marker'), kind, place, ...look };
}

export function makeProp(doc: TrackDocument, kind: PropElement['kind'], place: Placement): PropElement {
  const { alongMm, acrossMm, heightMm } = PROP_PRESETS[kind];
  return { id: newId('e'), type: 'prop', layerId: layerFor(doc, 'prop'), kind, place, alongMm, acrossMm, heightMm, offsetMm: 0 };
}

export const makeText = (doc: TrackDocument, x: number, y: number): TextElement => ({
  id: newId('e'), type: 'text', layerId: layerFor(doc, 'text'), x, y, rotation: 0, text: 'Text', sizeMm: 60, align: 'start', bold: true, color: 'line',
});

export const makeArea = (doc: TrackDocument, outline: PathShape): ZoneElement =>
  ({ id: newId('e'), type: 'zone', layerId: layerFor(doc, 'zone'), outline, fill: 'line', flipsLine: true });

export function itemName(item: Item): string {
  if (item.type === 'component') return componentDef(item.kind)?.label ?? item.kind;
  if (item.type === 'marker') return MARKER_PRESETS[item.kind].name;
  if (item.type === 'prop') return PROP_PRESETS[item.kind].name;
  if (item.type === 'own') return item.part.title;
  return SPAN_NAME[item.kind];
}

const TYPE_NAME = { path: 'Line', zone: 'Area', text: 'Text', image: 'Picture', dimension: 'Measurement' } as const;

/** What it is, whatever name it was given. Things with the same answer are of one kind: all gaps, all zigzags. */
export function kindName(e: TrackElement): string {
  if (e.type === 'component' || e.type === 'marker' || e.type === 'span' || e.type === 'prop') return itemName({ type: e.type, kind: e.kind } as Item);
  return TYPE_NAME[e.type];
}

/** The name given by the person, or one that says what it is. */
export function nameOf(e: TrackElement): string {
  if (e.name) return e.name;
  if (e.type === 'text') return e.text.split('\n')[0].slice(0, 40) || kindName(e);
  if (e.type === 'path' && e.shape.closed) return 'Closed line';
  return kindName(e);
}
