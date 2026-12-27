/**
 * The visible shape of every colour, as closed outlines.
 *
 * A cutter follows a line, but does not know how wide it is. So the picture is broken into simple
 * pieces, the same ones the brightness map is painted from, and every edge of a piece is cut where it
 * meets another edge. A part of an edge belongs to an outline where its two sides show different colours.
 */
import type { HexColor } from '../document/types';
import * as B from '../geometry/bounds';
import { cellKey, cellsAlong } from '../geometry/spatial';
import { type Vec, addScaled, cross, dist, dot, len, lerp, right, sub, turnBetween, unit } from '../geometry/vec';
import { fillPolygon, strokePolygons } from '../raster';
import type { Contour, Scene, ShapeNode } from '../scene/nodes';

type Ring = readonly Vec[];

export interface Outline {
  readonly color: HexColor;
  /** Around the colour with the colour on the right-hand side, and around its holes the other way. */
  readonly loops: readonly Ring[];
}

interface Piece {
  readonly ring: Ring;
  readonly box: B.Bounds;
  /** Null for an edge that shows nothing itself: the end of the board, and of an area that hides a line. */
  readonly color: HexColor | null;
  /** The piece shows only inside this. */
  readonly within?: Ring;
}

/** Points closer than this are the same point, mm. */
const SAME = 1e-3;
/** How far beside an edge its two colours are looked up, mm. Where a straight line runs into a wide bend, their edges are no further apart than this. */
const BESIDE = 1e-5;
/** The outline may be off by this much after leaving out points that lie on a straight line, mm. */
const STRAIGHT = 0.005;
/** With more edges, or more parts of them, it takes longer than anyone waits. The largest template has 7,000 and 17,000. */
const MOST_EDGES = 300_000;
const MOST_PARTS = 1_000_000;

const rectangle = ({ minX, minY, maxX, maxY }: B.Bounds): Ring =>
  [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }];

/** All pieces in the order they are painted. */
function piecesOf(scene: Scene): Piece[] {
  const pieces: Piece[] = [];
  const put = (ring: Ring, color: HexColor | null, within?: Ring) => {
    if (ring.length > 2) pieces.push({ ring, color, within, box: B.ofPoints(ring) });
  };
  const shape = (node: ShapeNode, within?: Ring) => {
    const { fill, stroke } = node;
    const each = (make: (c: Contour) => readonly Ring[], color: HexColor) => {
      for (const c of node.contours) for (const ring of make(c)) put(ring, color, within);
    };
    if (fill) each((c) => [fillPolygon(c)], fill);
    if (stroke) each((c) => strokePolygons(c, stroke), stroke.color);
  };
  put(rectangle(B.rect(0, 0, scene.widthMm, scene.heightMm)), null);
  for (const node of scene.nodes) {
    if (node.kind === 'shape') shape(node);
    else if (node.kind === 'clip') {
      const outline = fillPolygon(node.outline);
      put(outline, null);
      for (const child of node.children) shape(child, outline);
    }
  }
  return pieces;
}

/** Inside means that the ring runs round the point, in whatever direction. */
function inside(ring: Ring, p: Vec): boolean {
  let winding = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    if (a.y <= p.y === b.y <= p.y) continue;
    const side = cross(sub(b, a), sub(p, a));
    if (a.y <= p.y ? side > 0 : side < 0) winding += a.y <= p.y ? 1 : -1;
  }
  return winding !== 0;
}

class Cells {
  private readonly lists = new Map<number, number[]>();
  constructor(private readonly size: number) {}

  add(cx: number, cy: number, i: number): void {
    const key = cellKey(cx, cy);
    const list = this.lists.get(key);
    if (!list) this.lists.set(key, [i]);
    else if (list[list.length - 1] !== i) list.push(i);
  }
  /** Every cell the piece may cover: in each column, from the highest to the lowest cell of its edge. */
  addArea(ring: Ring, i: number): void {
    const rows = new Map<number, [number, number]>();
    ring.forEach((a, k) => cellsAlong(a, ring[(k + 1) % ring.length], this.size, SAME, (cx, cy) => {
      const row = rows.get(cx);
      if (!row) rows.set(cx, [cy, cy]);
      else if (cy < row[0]) row[0] = cy;
      else if (cy > row[1]) row[1] = cy;
    }));
    for (const [cx, [from, to]] of rows) for (let cy = from; cy <= to; cy++) this.add(cx, cy, i);
  }
  at(p: Vec): readonly number[] {
    return this.lists.get(cellKey(Math.floor(p.x / this.size), Math.floor(p.y / this.size))) ?? [];
  }
  get(cx: number, cy: number): readonly number[] {
    return this.lists.get(cellKey(cx, cy)) ?? [];
  }
}

/** Gives every point a number. Points that are practically the same get the same one. */
class Points {
  readonly list: Vec[] = [];
  private readonly cells = new Map<number, number[]>();
  private static readonly SIZE = 8 * SAME;

  /** Boards end at 50 m, so a coordinate needs at most 23 bits here, and two of them fit into one number. */
  private static key(cx: number, cy: number): number {
    return (cx + 8) * 2 ** 26 + cy + 8;
  }
  idOf(p: Vec): number {
    const cell = (v: number) => Math.floor(v / Points.SIZE);
    for (let x = cell(p.x - SAME); x <= cell(p.x + SAME); x++) {
      for (let y = cell(p.y - SAME); y <= cell(p.y + SAME); y++) {
        for (const i of this.cells.get(Points.key(x, y)) ?? []) if (dist(this.list[i], p) < SAME) return i;
      }
    }
    const id = this.list.push(p) - 1;
    const key = Points.key(cell(p.x), cell(p.y));
    const list = this.cells.get(key);
    if (list) list.push(id);
    else this.cells.set(key, [id]);
    return id;
  }
}

/** Whether the boxes around two edges touch. Most neighbours fail this, and it costs almost nothing. */
const mayMeet = (a: Vec, b: Vec, p: Vec, q: Vec): boolean =>
  Math.min(a.x, b.x) - SAME < Math.max(p.x, q.x) && Math.min(p.x, q.x) - SAME < Math.max(a.x, b.x)
  && Math.min(a.y, b.y) - SAME < Math.max(p.y, q.y) && Math.min(p.y, q.y) - SAME < Math.max(a.y, b.y);

/** Where the edge a-b has to be cut because of the edge p-q, as shares of its length. */
function cutsBy(a: Vec, b: Vec, p: Vec, q: Vec, put: (t: number) => void): void {
  const d = sub(b, a);
  const e = sub(q, p);
  const l = len(d);
  const slope = cross(d, e);
  if (Math.abs(slope) < 1e-9 * l * len(e)) {
    // Side by side. Where they lie on each other, the ends of one cut the other.
    for (const x of [p, q]) if (Math.abs(cross(d, sub(x, a))) / l < SAME / 10) put(dot(sub(x, a), d) / (l * l));
    return;
  }
  const u = cross(sub(p, a), d) / slope;
  const reach = SAME / 10 / len(e);
  if (u > -reach && u < 1 + reach) put(cross(sub(p, a), e) / slope);
}

/** Follows the parts from point to point until each loop is closed. Null when one stays open. */
function loopsOf(parts: ReadonlyMap<number, readonly number[]>, points: readonly Vec[]): Ring[] | null {
  const open = new Map([...parts].map(([from, to]) => [from, [...to]]));
  const loops: Ring[] = [];
  for (const start of open.keys()) {
    while (open.get(start)!.length > 0) {
      const loop: Vec[] = [];
      let at = start;
      let heading: Vec | null = null;
      do {
        const exits = open.get(at);
        if (!exits?.length) return null;
        loop.push(points[at]);
        // Where two corners touch, the sharpest turn to the right stays with the same area.
        let best = 0;
        if (heading && exits.length > 1) {
          const turn = (to: number) => turnBetween(heading!, sub(points[to], points[at]));
          for (let k = 1; k < exits.length; k++) if (turn(exits[k]) > turn(exits[best])) best = k;
        }
        const [next] = exits.splice(best, 1);
        heading = sub(points[next], points[at]);
        at = next;
      } while (at !== start);
      loops.push(loop);
    }
  }
  return loops;
}

/** Leaves out points between which the outline is as good as straight. */
function tidied(loop: Ring): Ring {
  const keep: Vec[] = [loop[0]];
  let skipped: Vec[] = [];
  for (let i = 1; i <= loop.length; i++) {
    const from = keep[keep.length - 1];
    const to = loop[i % loop.length];
    const d = sub(to, from);
    const l = len(d);
    const off = (p: Vec) => (l < SAME ? dist(p, from) : Math.abs(cross(d, sub(p, from))) / l);
    const backwards = skipped.some((p) => dot(sub(p, from), d) < 0 || dot(sub(p, from), d) > l * l);
    if (skipped.length > 0 && (backwards || skipped.some((p) => off(p) > STRAIGHT))) {
      keep.push(skipped[skipped.length - 1]);
      skipped = [];
    }
    if (i < loop.length) skipped.push(to);
  }
  if (skipped.length > 0) {
    const d = sub(loop[0], keep[keep.length - 1]);
    const l = len(d);
    if (l < SAME || skipped.some((p) => Math.abs(cross(d, sub(p, keep[keep.length - 1]))) / l > STRAIGHT)) keep.push(skipped[skipped.length - 1]);
  }
  return keep;
}

const areaOf = (ring: Ring): number => ring.reduce((sum, p, i) => sum + cross(p, ring[(i + 1) % ring.length]), 0) / 2;

/** The outlines of a scene, or null when it has too many pieces or a loop does not close. Text and pictures are left out. */
export function outlinesOf(scene: Scene): Outline[] | null {
  const pieces = piecesOf(scene);
  const from: Vec[] = [];
  const to: Vec[] = [];
  for (const { ring } of pieces) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (dist(a, b) < 1e-9) return;
      from.push(a);
      to.push(b);
    });
    if (from.length > MOST_EDGES) return null;
  }
  const size = Math.max(10, Math.sqrt(scene.widthMm * scene.heightMm) / 300);
  const edges = new Cells(size);
  const areas = new Cells(size);
  from.forEach((a, i) => cellsAlong(a, to[i], size, SAME, (cx, cy) => edges.add(cx, cy, i)));
  pieces.forEach((p, i) => { if (p.color) areas.addArea(p.ring, i); });

  const colorAt = (p: Vec): HexColor => {
    if (p.x < 0 || p.y < 0 || p.x > scene.widthMm || p.y > scene.heightMm) return scene.background;
    const near = areas.at(p);
    for (let k = near.length - 1; k >= 0; k--) {
      const { box, ring, within, color } = pieces[near[k]];
      if (B.contains(box, p) && inside(ring, p) && (!within || inside(within, p))) return color!;
    }
    return scene.background;
  };

  const points = new Points();
  const parts = new Map<HexColor, Map<number, number[]>>();
  const add = (color: HexColor, a: number, b: number) => {
    if (color === scene.background || a === b) return;
    let own = parts.get(color);
    if (!own) parts.set(color, (own = new Map()));
    const back = own.get(b)?.indexOf(a) ?? -1;
    // There and back again: an area without any width.
    if (back >= 0) own.get(b)!.splice(back, 1);
    else if (!own.get(a)?.includes(b)) own.set(a, [...(own.get(a) ?? []), b]);
  };

  let work = 0;
  const seen = new Int32Array(from.length).fill(-1);
  for (let i = 0; i < from.length; i++) {
    const [a, b] = [from[i], to[i]];
    const cuts = [0, 1];
    seen[i] = i;
    cellsAlong(a, b, size, SAME, (cx, cy) => {
      for (const j of edges.get(cx, cy)) {
        if (seen[j] === i) continue;
        seen[j] = i;
        if (mayMeet(a, b, from[j], to[j])) cutsBy(a, b, from[j], to[j], (t) => { if (t > 0 && t < 1) cuts.push(t); });
      }
    });
    work += cuts.length;
    if (work > MOST_PARTS) return null;
    cuts.sort((x, y) => x - y);
    const length = dist(a, b);
    const across = right(unit(sub(b, a)));
    for (let k = 1; k < cuts.length; k++) {
      const part = (cuts[k] - cuts[k - 1]) * length;
      if (part < 1e-6) continue;
      const middle = lerp(a, b, (cuts[k] + cuts[k - 1]) / 2);
      const off = Math.min(part / 100, BESIDE);
      const [onRight, onLeft] = [colorAt(addScaled(middle, across, off)), colorAt(addScaled(middle, across, -off))];
      if (onRight === onLeft) continue;
      const [u, v] = [points.idOf(lerp(a, b, cuts[k - 1])), points.idOf(lerp(a, b, cuts[k]))];
      add(onRight, u, v);
      add(onLeft, v, u);
    }
  }

  const outlines: Outline[] = [];
  for (const [color, own] of parts) {
    const loops = loopsOf(own, points.list);
    if (!loops) return null;
    outlines.push({ color, loops: loops.map(tidied).filter((l) => l.length > 2 && Math.abs(areaOf(l)) > SAME) });
  }
  return outlines;
}
