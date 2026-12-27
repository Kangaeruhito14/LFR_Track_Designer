/**
 * Where lines touch.
 *
 * Four things can happen where two lines come near each other:
 *   - they cross, on one level or with a bridge between them;
 *   - an end lands on another line (or on another end), which joins them;
 *   - an end stops just short, which looks joined on screen but leaves a gap in print;
 *   - they run on top of each other.
 * The graph is built from the first two. The other two are reported to the user.
 */
import * as B from '../geometry/bounds';
import { crossings, selfCrossings } from '../geometry/intersect';
import { nearestOnPath, normalizeS, pointAtS } from '../geometry/path';
import { gridOf } from '../geometry/spatial';
import { JOIN_MM } from '../geometry/tolerance';
import { type Vec, dist, dot, sub } from '../geometry/vec';
import { type TrackPath, resolveAnchor, trackPaths } from '../document/paths';
import type { TrackDocument } from '../document/types';

export interface PlaceOnPath {
  readonly pathId: string;
  readonly s: number;
}

export interface Contact {
  readonly kind: 'cross' | 'end';
  readonly point: Vec;
  readonly a: PlaceOnPath;
  readonly b: PlaceOnPath;
}

export interface BridgedCrossing {
  readonly point: Vec;
  readonly over: PlaceOnPath;
  readonly under: PlaceOnPath;
  readonly bridgeId: string;
}

export interface NearMiss {
  /** The loose end. */
  readonly end: PlaceOnPath & { readonly side: 'start' | 'end' };
  readonly point: Vec;
  /** The place it almost reaches. */
  readonly target: PlaceOnPath;
  readonly targetPoint: Vec;
  /** White space left between the two lines, mm. */
  readonly gapMm: number;
}

export interface Overlap {
  readonly a: string;
  readonly b: string;
  readonly from: Vec;
  readonly to: Vec;
  readonly lengthMm: number;
}

/** An end that pokes through the line it meets, but stays hidden inside that line's ink. */
export interface Trim {
  readonly pathId: string;
  readonly side: 'start' | 'end';
  /** The line effectively begins or stops here. */
  readonly s: number;
}

export interface Contacts {
  readonly contacts: readonly Contact[];
  readonly trims: readonly Trim[];
  readonly bridged: readonly BridgedCrossing[];
  readonly nearMisses: readonly NearMiss[];
  readonly overlaps: readonly Overlap[];
  /** False when there were too many crossings to look at all of them. */
  readonly complete: boolean;
}

/** No track has this many crossings. A scribble or a damaged file can. */
export const MAX_CROSSINGS = 2000;
/** Places compared at most while looking for lines on top of each other. */
const MAX_OVERLAP_SAMPLES = 1_000_000;

interface BridgeDeck {
  readonly id: string;
  readonly pathId: string;
  readonly s: number;
  readonly half: number;
}

const bridgesOf = (doc: TrackDocument): BridgeDeck[] =>
  doc.elements.flatMap((e) => {
    if (e.type !== 'prop' || e.kind !== 'bridge' || e.hidden || e.place.on !== 'path') return [];
    const at = resolveAnchor(doc, e.place.at);
    return at ? [{ id: e.id, pathId: at.path.id, s: at.s, half: e.alongMm / 2 }] : [];
  });

function onDeck(deck: BridgeDeck, path: TrackPath, s: number): boolean {
  if (deck.pathId !== path.id) return false;
  const apart = Math.abs(s - deck.s);
  return Math.min(apart, path.path.closed ? path.path.length - apart : apart) <= deck.half;
}

/** The nearest place on `other`, skipping the stretch of the same path next to the end itself. */
function nearestElsewhere(path: TrackPath, s: number, point: Vec, other: TrackPath): { s: number; point: Vec; distance: number } | null {
  if (other !== path) return nearestOnPath(other.path, point);
  // Go along the path until it has really left the neighbourhood of the end, then look from there.
  const { points, s: at } = path.poly;
  const clear = Math.max(path.widthMm * 1.5, 5);
  const fromStart = s < path.path.length / 2;
  let i = fromStart ? 0 : points.length - 1;
  const step = fromStart ? 1 : -1;
  while (i >= 0 && i < points.length && dist(points[i], point) < clear) i += step;
  if (i < 0 || i >= points.length) return null;
  const [lo, hi] = fromStart ? [i, points.length - 1] : [0, i];
  let best: { s: number; point: Vec; distance: number } | null = null;
  for (let k = lo; k < hi; k++) {
    const a = points[k];
    const d = sub(points[k + 1], a);
    const l2 = dot(d, d);
    const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, dot(sub(point, a), d) / l2));
    const q = { x: a.x + d.x * t, y: a.y + d.y * t };
    const distance = dist(q, point);
    if (!best || distance < best.distance) best = { s: at[k] + (at[k + 1] - at[k]) * t, point: q, distance };
  }
  return best;
}

const OVERLAP_STEP_MM = 10;

/** Stretches where two lines lie on top of each other and point the same way or opposite ways. */
function findOverlaps(a: TrackPath, b: TrackPath): Overlap[] {
  const found: Overlap[] = [];
  const step = OVERLAP_STEP_MM;
  const grid = gridOf(b.poly);
  let run: { from: Vec; to: Vec; s0: number; s1: number } | null = null;
  const close = () => {
    if (run && run.s1 - run.s0 >= Math.max(20, a.widthMm)) {
      found.push({ a: a.id, b: b.id, from: run.from, to: run.to, lengthMm: run.s1 - run.s0 });
    }
    run = null;
  };
  for (let s = step / 2; s < a.path.length; s += step) {
    const { point, tangent } = pointAtS(a.path, s);
    const hit = grid.near(point, point, JOIN_MM).some((j) => {
      const p = b.poly.points[j];
      const d = sub(b.poly.points[j + 1], p);
      const l = Math.hypot(d.x, d.y);
      if (l === 0) return false;
      const off = sub(point, p);
      const along = dot(off, d) / l;
      const across = Math.abs(off.x * d.y - off.y * d.x) / l;
      return across < JOIN_MM && along > -JOIN_MM && along < l + JOIN_MM && Math.abs(dot(tangent, d) / l) > 0.999;
    });
    if (!hit) close();
    else if (run) Object.assign(run, { to: point, s1: s + step / 2 });
    else run = { from: point, to: point, s0: s - step / 2, s1: s + step / 2 };
  }
  close();
  return found;
}

const cache = new WeakMap<TrackPath[], WeakMap<TrackDocument, Contacts>>();

export function findContacts(doc: TrackDocument): Contacts {
  const paths = trackPaths(doc);
  let perDoc = cache.get(paths);
  if (!perDoc) cache.set(paths, (perDoc = new WeakMap()));
  let result = perDoc.get(doc);
  if (!result) perDoc.set(doc, (result = compute(doc, paths)));
  return result;
}

/** Is the point inside the box, or closer to it than `pad`? Called for every end and every line. */
const nearBox = (box: B.Bounds, p: Vec, pad: number): boolean =>
  p.x >= box.minX - pad && p.x <= box.maxX + pad && p.y >= box.minY - pad && p.y <= box.maxY + pad;

function compute(doc: TrackDocument, paths: readonly TrackPath[]): Contacts {
  const decks = bridgesOf(doc);
  const contacts: Contact[] = [];
  const trims: Trim[] = [];
  const bridged: BridgedCrossing[] = [];
  const nearMisses: NearMiss[] = [];
  const overlaps: Overlap[] = [];

  const addCrossing = (a: TrackPath, sA: number, b: TrackPath, sB: number, point: Vec): void => {
    const onA = decks.find((d) => onDeck(d, a, sA));
    const onB = decks.find((d) => onDeck(d, b, sB));
    const pa = { pathId: a.id, s: sA };
    const pb = { pathId: b.id, s: sB };
    // A deck that covers both lines cannot tell which one is on top, so it does not separate them.
    if (onA && !onB) bridged.push({ point, over: pa, under: pb, bridgeId: onA.id });
    else if (onB && !onA) bridged.push({ point, over: pb, under: pa, bridgeId: onB.id });
    else if (onA && onB && onA.id !== onB.id) bridged.push({ point, over: pa, under: pb, bridgeId: onA.id });
    else if (onA && a === b) {
      // One line crossing itself: the pass closer to the middle of the deck is the upper one.
      const near = (s: number) => {
        const apart = Math.abs(s - onA.s);
        return Math.min(apart, a.path.closed ? a.path.length - apart : apart);
      };
      const upper = near(sA) <= near(sB);
      if (Math.abs(near(sA) - near(sB)) < 1) contacts.push({ kind: 'cross', point, a: pa, b: pb });
      else bridged.push({ point, over: upper ? pa : pb, under: upper ? pb : pa, bridgeId: onA.id });
    } else contacts.push({ kind: 'cross', point, a: pa, b: pb });
  };

  const room = () => MAX_CROSSINGS - contacts.length - bridged.length;
  let samples = 0;
  for (let i = 0; i < paths.length && room() > 0; i++) {
    const a = paths[i];
    if (a.path.pieces.length === 0) continue;
    for (const hit of selfCrossings(a.poly, room())) addCrossing(a, hit.sA, a, hit.sB, hit.point);
    const box = B.expand(a.path.bounds, 1);
    for (let j = i + 1; j < paths.length && room() > 0; j++) {
      const b = paths[j];
      if (b.path.pieces.length === 0 || !B.overlaps(box, b.path.bounds)) continue;
      for (const hit of crossings(a.poly, b.poly, room())) addCrossing(a, hit.sA, b, hit.sB, hit.point);
      samples += a.path.length / OVERLAP_STEP_MM;
      if (samples < MAX_OVERLAP_SAMPLES) overlaps.push(...findOverlaps(a, b));
    }
  }
  const complete = room() > 0 && samples < MAX_OVERLAP_SAMPLES;

  for (const a of paths) {
    if (a.path.closed || a.path.pieces.length === 0) continue;
    for (const side of ['start', 'end'] as const) {
      const s = side === 'start' ? 0 : a.path.length;
      const { point } = pointAtS(a.path, s);
      let miss: NearMiss | null = null;
      for (const b of paths) {
        if (b.path.pieces.length === 0 || !nearBox(b.path.bounds, point, a.widthMm + b.widthMm + 5)) continue;
        const near = nearestElsewhere(a, s, point, b);
        if (!near) continue;
        const atEnd = !b.path.closed && (near.s < 1e-6 || near.s > b.path.length - 1e-6);
        // An end inside the ink of a line it meets from the side is joined to it. Two ends face
        // each other instead, so half a line width between them really is white space.
        const reach = atEnd ? JOIN_MM : Math.max(JOIN_MM, b.widthMm / 2);
        if (near.distance <= reach) {
          miss = null;
          const through = contacts.find((c) => c.kind === 'cross' && [[c.a, c.b], [c.b, c.a]].some(([m, o]) =>
            m.pathId === a.id && o.pathId === b.id && Math.abs(m.s - s) <= 4 * b.widthMm && Math.abs(m.s - s) > JOIN_MM));
          if (through) {
            const own = [through.a, through.b].filter((m) => m.pathId === a.id);
            trims.push({ pathId: a.id, side, s: own.reduce((x, m) => (Math.abs(m.s - s) < Math.abs(x.s - s) ? m : x)).s });
            break;
          }
          contacts.push({ kind: 'end', point: near.point, a: { pathId: a.id, s }, b: { pathId: b.id, s: normalizeS(b.path, near.s) } });
          break;
        }
        const gapMm = near.distance - (atEnd ? 0 : b.widthMm / 2);
        if (gapMm <= Math.max(a.widthMm, 5) && (!miss || gapMm < miss.gapMm)) {
          miss = { end: { pathId: a.id, s, side }, point, target: { pathId: b.id, s: near.s }, targetPoint: near.point, gapMm };
        }
      }
      if (miss) nearMisses.push(miss);
    }
  }
  return { contacts, trims, bridged, nearMisses, overlaps, complete };
}
