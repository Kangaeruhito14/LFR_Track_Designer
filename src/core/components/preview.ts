/** Small pictures of library items, drawn by the same code as the board, so they cannot be out of date. */
import { boundsOf, boundsOfAll } from '../document/bounds';
import { createDocument } from '../document/create';
import { addElements, elementById } from '../document/edit';
import { type Item, makeComponent, makeMarker, makeProp, makeSpan } from '../document/make';
import { anchorAt, findPath } from '../document/paths';
import type { TrackDocument } from '../document/types';
import * as B from '../geometry/bounds';
import { buildScene } from '../scene/build';
import type { Scene } from '../scene/nodes';

export interface Preview {
  readonly scene: Scene;
  readonly viewBox: string;
}

const made = new Map<string, Preview>();

/** Width of the picture against its height. */
const RATIO = 1.5;

function frame(doc: TrackDocument, box: B.Bounds, least: number): Preview {
  const c = B.center(box);
  const h = Math.max(B.height(box), B.width(box) / RATIO, least) * 1.16;
  const w = h * RATIO;
  return { scene: buildScene(doc), viewBox: [c.x - w / 2, c.y - h / 2, w, h].map((v) => v.toFixed(1)).join(' ') };
}

/** Drawn as it is, but never with a line so thin that it could not be seen. */
function buildOwn(part: TrackDocument): Preview {
  const box = boundsOfAll(part);
  const widthMm = Math.max(part.line.widthMm, Math.max(B.height(box), B.width(box) / RATIO) / 34);
  return frame({ ...part, line: { ...part.line, widthMm } }, box, 150);
}

function build(item: Item): Preview {
  if (item.type === 'own') return buildOwn(item.part);
  const blank = createDocument();
  if (item.type === 'component') {
    // Large shapes get a wider line, or it would vanish at this size.
    const element = makeComponent(blank, item.kind, 0, 0);
    const size = boundsOf(addElements(blank, [element]), new Set([element.id]));
    const widthMm = Math.max(B.height(size), B.width(size) / RATIO, 150) / 17;
    const doc = addElements({ ...blank, line: { ...blank.line, widthMm } }, [{ ...element, widthMm }]);
    return frame(doc, boundsOf(doc, new Set([element.id])), 150);
  }
  const length = item.type === 'prop' ? 900 : 420;
  const line = { ...makeComponent(blank, 'straight', 0, 0), params: { length } };
  const base = addElements(blank, [line]);
  const path = findPath(base, `${line.id}/0`)!;
  const at = anchorAt(path, length / 2);
  const place = { on: 'path' as const, at };
  // The words under a marker would be too small to read here.
  const element = item.type === 'span' ? makeSpan(base, item.kind, at)
    : item.type === 'marker' ? { ...makeMarker(base, item.kind, place), ...(item.kind === 'checkpoint' ? {} : { label: undefined }) } : makeProp(base, item.kind, place);
  const doc = addElements(base, [element]);
  const own = boundsOf(doc, new Set([elementById(doc, element.id)!.id]));
  // Markers are seen close up, with a piece of the line they belong to.
  const box = item.type === 'span' ? B.expand(own, 60) : B.expand(B.union(own, B.rect(length / 2 - 40, -20, 80, 40)), item.type === 'prop' ? 40 : 14);
  return frame(doc, box, 0);
}

export function previewOf(item: Item): Preview {
  const key = `${item.type} ${item.kind}`;
  let preview = made.get(key);
  if (!preview) made.set(key, (preview = build(item)));
  return preview;
}
