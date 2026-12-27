/**
 * The home page is a track.
 *
 * The page leaves places free for the line, called lanes. This turns them into one line that runs
 * through all of them, as an ordinary track document: the renderer of the studio draws it, and at the
 * end of the page the studio can open it. Nothing here touches the browser, so it can be tested.
 */
import { LAYER, createDocument } from '@/core/document/create';
import { addElements } from '@/core/document/edit';
import { markerPreset } from '@/core/document/presets';
import type { SpanElement, SpanKind, TrackDocument, TrackElement } from '@/core/document/types';
import { type PathNode, makeNode } from '@/core/geometry/path';
import { type Vec, clamp, fromAngle, tidy } from '@/core/geometry/vec';

/** A rectangle, in millimetres on the track. */
export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type FigureName = 'opening' | 'under' | 'pass' | 'gap' | 'bends' | 'loop' | 'sheet' | 'rows' | 'finish';
export interface Lane extends Box { readonly figure: FigureName }

/** Measurements drawn next to the line. */
export type Note =
  | { readonly kind: 'radius'; readonly centre: Vec; readonly radius: number; readonly to: Vec }
  | { readonly kind: 'length'; readonly a: Vec; readonly b: Vec; readonly lengthMm: number }
  | { readonly kind: 'crossing'; readonly at: Vec }
  | { readonly kind: 'page'; readonly box: Box; readonly name: string };

export interface PageTrack {
  readonly doc: TrackDocument;
  /** Id of the one line. */
  readonly line: string;
  readonly notes: readonly Note[];
}

const LINE = 'line';
const LINE_MM = 20;
const BOX_MM = 130;
/** Radius of the bends that lead from one lane to the next, where there is room for it. */
const BEND_MM = 130;
/** The line keeps this far away from the edge of a lane. */
const EDGE_MM = 24;
const A4 = { w: 210, h: 297 };
const OVERLAP_MM = 10;

/** Draws corner by corner and remembers what sits on the line. */
class Pen {
  readonly nodes: PathNode[] = [];
  readonly spans: SpanElement[] = [];
  readonly notes: Note[] = [];
  x = 0;
  y = 0;

  /** To the next corner. `bulge` 1 makes the way there a half circle. */
  to(x: number, y: number, radius = 0, bulge = 0): this {
    if (bulge !== 0) this.nodes.push(makeNode({ ...this.nodes.pop()!, bulge }));
    this.nodes.push(makeNode({ id: `n${this.nodes.length}`, x: tidy(x), y: tidy(y), radius: radius > 0 ? tidy(radius) : undefined }));
    this.x = x;
    this.y = y;
    return this;
  }

  /** Changes the line half-way between the last two corners. */
  span(kind: SpanKind, lengthMm: number, f = 0.5, extra: Partial<SpanElement> = {}): this {
    const from = this.nodes[this.nodes.length - 2];
    this.spans.push({ id: `s${this.spans.length}`, type: 'span', layerId: LAYER.track, kind, at: { pathId: LINE, nodeId: from.id, f }, lengthMm: tidy(lengthMm), ...extra });
    return this;
  }
}

interface Figure {
  /** Where the line comes in at the top. `x` is where it is now, and it stays there if the figure allows it. */
  readonly enter: (box: Box, x: number) => number;
  /** From the top of the lane to the bottom. `next` is where the following lane wants the line. */
  readonly draw: (pen: Pen, box: Box, next: number) => void;
}

const inside = (b: Box, x: number): number => clamp(x, b.x + Math.min(EDGE_MM, b.w / 2), b.x + b.w - Math.min(EDGE_MM, b.w / 2));
const middle = (b: Box): number => b.x + b.w / 2;
/** Far enough from the side of a lane that the robot, too, vanishes behind a picture as wide as the lane. */
const side = (b: Box): number => clamp(b.w * 0.075, EDGE_MM, 76);

/** Where the line is already, if that is good enough. A sideways step of a few millimetres looks like a mistake. */
const stay = (x: number, low: number, high: number, otherwise: number): number => (x >= low && x <= high ? x : otherwise);

/** Down, across and down again. The line never turns on one of the `edges`, only between them. */
function shift(pen: Pen, x: number, y: number, edges: readonly number[] = []): void {
  const dx = Math.abs(x - pen.x);
  if (dx > 0.5) {
    const near = edges.filter((e) => e > pen.y && e < y).sort((a, b) => a - b);
    const [starts, ends] = [[pen.y, ...near.map((e) => e + LINE_MM)], [...near.map((e) => e - LINE_MM), y]];
    const rooms = starts.map((from, i) => ({ from, room: Math.max(0, ends[i] - from) }));
    const { from, room } = rooms.reduce((best, o) => (o.room > best.room + 1 ? o : best));
    const r = Math.min(BEND_MM, room / 2, dx / 2);
    pen.to(pen.x, from + room / 2, r).to(x, from + room / 2, r);
  }
  pen.to(x, y);
}

/** Radii of the figure that shows them, largest first. The set that fits the lane is used. */
const RADII = [[150, 100, 75, 50], [120, 80, 60, 40], [90, 60, 45, 30]];
const widthOf = (radii: readonly number[]): number => 2 * radii.reduce((sum, r) => sum + r, 0);
const radiiFor = (b: Box): readonly number[] => RADII.find((set) => widthOf(set) + 2 * EDGE_MM <= b.w) ?? RADII[RADII.length - 1];

const FIGURES: Readonly<Record<FigureName, Figure>> = {
  /** The start box, a dark block, sawteeth, half circles: three rows, joined by U-turns. */
  opening: {
    enter: (b) => b.x + EDGE_MM + BOX_MM / 2,
    draw(pen, b) {
      const [left, right] = [b.x + side(b), b.x + b.w - side(b)];
      const top = b.y + BOX_MM / 2;
      const r = clamp((b.h - BOX_MM / 2 - 40) / 5.2, 60, 190);
      const [first, second, third] = [top, top + 2 * r, top + 4 * r];
      pen.to(b.x + EDGE_MM + BOX_MM / 2, first).to(right, first, r);
      pen.span('invert', Math.min(300, b.w * 0.3), 0.52, { bandMm: 190 });
      pen.to(right, second, r);

      const pitch = 104;
      const reach = Math.min(82, r * 0.62);
      const teeth = clamp(Math.floor((b.w - 2 * EDGE_MM - 2 * r - 120) / pitch), 1, 5);
      const from = middle(b) + (teeth * pitch) / 2;
      pen.to(from, second);
      for (let i = 0; i < teeth; i++) pen.to(from - (i + 0.25) * pitch, second - reach).to(from - (i + 0.75) * pitch, second + reach);
      pen.to(from - teeth * pitch, second).to(left, second, r).to(left, third, r);

      const hump = Math.min(70, r * 0.6);
      const humps = clamp(Math.floor((b.w - 2 * EDGE_MM - 2 * r - 100) / (2 * hump)), 1, 3);
      const start = middle(b) - humps * hump;
      pen.to(start, third);
      for (let i = 1; i <= humps; i++) pen.to(start + 2 * hump * i, third, 0, 1);
      pen.to(right, third, r).to(right, b.y + b.h);
    },
  },

  /** Straight on, for the places where the page only has to be passed. */
  pass: { enter: (b, x) => stay(x, b.x + EDGE_MM, b.x + b.w - EDGE_MM, middle(b)), draw: (pen, b) => void pen.to(pen.x, b.y + b.h) },

  /** Hidden behind a picture, so it can come out wherever the next lane begins. */
  under: {
    enter: inside,
    draw(pen, b, next) {
      shift(pen, inside(b, next), b.y + b.h * 0.36);
      pen.to(pen.x, b.y + b.h);
    },
  },

  /** Straight on, with a piece missing. */
  gap: {
    enter: middle,
    draw(pen, b) {
      const x = middle(b);
      const lengthMm = 60;
      const y = b.y + b.h * 0.42;
      pen.to(x, b.y + b.h).span('gap', lengthMm, (y - b.y) / b.h);
      pen.notes.push({ kind: 'length', a: { x, y: y - lengthMm / 2 }, b: { x, y: y + lengthMm / 2 }, lengthMm });
    },
  },

  /** Up and down with bends that get tighter. */
  bends: {
    enter: (b) => b.x + clamp((b.w - widthOf(radiiFor(b))) / 2, EDGE_MM, 90),
    draw(pen, b, next) {
      const radii = radiiFor(b);
      const [high, low] = [b.y + LINE_MM * 2, b.y + b.h - LINE_MM * 3];
      let { x } = pen;
      radii.forEach((r, i) => {
        const down = i % 2 === 0;
        const y = down ? low : high;
        const centre = { x: x + r, y: down ? y - r : y + r };
        const way = fromAngle(down ? 0.9 : -0.9, r);
        pen.notes.push({ kind: 'radius', centre, radius: r, to: { x: centre.x + way.x, y: centre.y + way.y } });
        pen.to(x, y, r);
        x += 2 * r;
        if (i < radii.length - 1) pen.to(x, y, r);
      });
      // The last bend may take a straight step to the place where the line is wanted next.
      x = stay(next, x, b.x + b.w, x);
      pen.to(x, high, radii[radii.length - 1]).to(x, b.y + b.h);
    },
  },

  /** Three quarters of a circle, back across its own way. */
  loop: {
    enter: (b, x) => stay(x, middle(b) + 60, b.x + b.w - 160, middle(b) + Math.min(190, b.w * 0.24)),
    draw(pen, b, next) {
      const { x } = pen;
      const r = Math.min(190, (x - b.x - EDGE_MM) / 2, (b.h * 0.62) / 2);
      const out = stay(next, x + 60, b.x + b.w - EDGE_MM, Math.min(b.x + b.w - EDGE_MM, x + r));
      const crossing = b.y + (b.h - 2 * r) * 0.42;
      const bend = Math.min(out - x, b.y + b.h - crossing, BEND_MM);
      pen.to(x, crossing + 2 * r, r).to(x - 2 * r, crossing + 2 * r, r).to(x - 2 * r, crossing, r).to(out, crossing, bend).to(out, b.y + b.h);
      pen.notes.push({ kind: 'crossing', at: { x, y: crossing } });
    },
  },

  /** Across a wall of A4 pages, drawn at the same scale as the line. */
  sheet: {
    enter: (b) => b.x + b.w * 0.22,
    draw(pen, b) {
      const at = (fx: number, fy: number, r = 0) => pen.to(b.x + b.w * fx, b.y + b.h * fy, r);
      const bend = Math.min(120, b.w * 0.16);
      at(0.22, 0.16, bend);
      at(0.8, 0.42, bend);
      at(0.8, 0.56, bend);
      at(0.3, 0.8, bend);
      at(0.3, 1);
      const [stepX, stepY] = [A4.w - OVERLAP_MM, A4.h - OVERLAP_MM];
      const cols = Math.max(1, Math.floor((b.w - OVERLAP_MM) / stepX));
      const rows = Math.max(1, Math.floor((b.h - OVERLAP_MM) / stepY));
      const [x0, y0] = [middle(b) - (cols * stepX + OVERLAP_MM) / 2, b.y + (b.h - rows * stepY - OVERLAP_MM) / 2];
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          pen.notes.push({ kind: 'page', box: { x: x0 + col * stepX, y: y0 + row * stepY, ...A4 }, name: `${String.fromCharCode(65 + row)}${col + 1}` });
        }
      }
    },
  },

  /** Wide rows, one under the other. */
  rows: {
    enter: (b, x) => stay(x, middle(b), b.x + b.w - EDGE_MM, b.x + b.w - side(b)),
    draw(pen, b, next) {
      const [left, right] = [b.x + EDGE_MM, pen.x];
      const out = stay(next, middle(b), b.x + b.w - EDGE_MM, right);
      const count = clamp(Math.floor(b.h / 320), 1, 2) * 2;
      const step = b.h / (count + 1);
      const r = Math.min(step / 2, (right - left) / 2, 190);
      for (let i = 0; i < count; i++) {
        const y = b.y + step * (i + 1);
        const [from, to] = i % 2 === 0 ? [right, left] : [left, i === count - 1 ? out : right];
        pen.to(from, y, r).to(to, y, r);
      }
      pen.to(out, b.y + b.h);
    },
  },

  /** Round one last corner and into the box. */
  finish: {
    enter: (b, x) => stay(x, b.x + b.w * 0.55, b.x + b.w - EDGE_MM, b.x + b.w * 0.72),
    draw(pen, b) {
      const y = b.y + b.h * 0.55;
      const x = Math.max(b.x + BOX_MM / 2, pen.x - b.w * 0.5);
      pen.to(pen.x, y, Math.min(190, y - b.y, (pen.x - x) * 0.6)).to(x, y);
    },
  },
};

/**
 * One line through all lanes, from top to bottom. The bands are dark parts of the page: there, the
 * line is light. Returns null while the page has no lanes to show, for example before it is laid out.
 */
export function pageTrack(page: { readonly w: number; readonly h: number }, places: readonly Lane[], bands: readonly Box[] = []): PageTrack | null {
  const lanes = places.filter((l) => l.w > 1 && l.h > 1).sort((a, b) => a.y - b.y);
  if (lanes.length === 0 || !(page.w > 0) || !(page.h > 0)) return null;
  const pen = new Pen();
  const edges = bands.flatMap((b) => [b.y, b.y + b.h]);
  lanes.forEach((lane, i) => {
    const { enter, draw } = FIGURES[lane.figure];
    if (i === 0) {
      pen.x = enter(lane, middle(lane));
      pen.y = lane.y;
      if (lane.figure !== 'opening') pen.to(pen.x, pen.y);
    } else shift(pen, enter(lane, pen.x), Math.max(lane.y, pen.y), edges);
    const next = lanes[i + 1];
    draw(pen, lane, next ? FIGURES[next.figure].enter(next, middle(next)) : pen.x);
  });
  const last = pen.nodes[pen.nodes.length - 1];
  const box = { alongMm: BOX_MM, acrossMm: BOX_MM } as const;
  const marker = (kind: 'start' | 'finish', nodeId: string, color: string): TrackElement => {
    const { name: _, hint: __, ...look } = markerPreset(kind, LINE_MM);
    return { id: kind, type: 'marker', layerId: LAYER.markings, kind, place: { on: 'path', at: { pathId: LINE, nodeId, f: 0 } }, ...look, ...box, color };
  };
  const doc = addElements(createDocument({ title: 'The home page', widthMm: Math.ceil(page.w), heightMm: Math.ceil(page.h) }), [
    { id: LINE, type: 'path', layerId: LAYER.track, shape: { closed: false, nodes: pen.nodes }, cap: 'flat', join: 'sharp' },
    ...bands.map((b, i): TrackElement => ({
      id: `band${i}`, type: 'zone', layerId: LAYER.track, fill: 'line', flipsLine: true,
      outline: { closed: true, nodes: [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y], k) => makeNode({ id: `n${k}`, x: tidy(x), y: tidy(y) })) },
    })),
    ...pen.spans,
    marker('start', pen.nodes[0].id, '#10b981'),
    marker('finish', last.id, 'line'),
  ]);
  return { doc, line: LINE, notes: pen.notes };
}
