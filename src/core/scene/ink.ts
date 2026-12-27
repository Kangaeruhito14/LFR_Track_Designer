/**
 * Where along a line there is ink, how wide it is, and where it turns light on dark.
 *
 * Gaps, dashes, inverted stretches and width changes all come together here, once. The picture, the
 * print, the exports and the test drive read the result, so a gap is the same gap everywhere.
 */
import type { SpanElement, TrackDocument } from '../document/types';
import { type TrackPath, isVisible, resolveAnchor } from '../document/paths';
import { EPSILON_MM } from '../geometry/tolerance';

export interface Stretch {
  /** Distances along the line. On a closed line, s1 can lie past the end. */
  readonly s0: number;
  readonly s1: number;
  readonly widthMm: number;
  /** Width of the dark block behind the line, where the line is light. */
  readonly bandMm?: number;
  /** The whole of a closed line. Its ends meet. */
  readonly loop: boolean;
}

interface Placed {
  readonly span: SpanElement;
  readonly from: number;
  readonly to: number;
}

const placed = new WeakMap<TrackDocument, Map<string, Placed[]>>();

/** All visible spans of a document, by line. */
function spansByPath(doc: TrackDocument): Map<string, Placed[]> {
  let map = placed.get(doc);
  if (!map) {
    map = new Map();
    for (const e of doc.elements) {
      if (e.type !== 'span' || !isVisible(doc, e)) continue;
      const at = resolveAnchor(doc, e.at);
      if (!at) continue;
      const list = map.get(at.path.id) ?? [];
      list.push({ span: e, from: at.s - e.lengthMm / 2, to: at.s + e.lengthMm / 2 });
      map.set(at.path.id, list);
    }
    placed.set(doc, map);
  }
  return map;
}

export const DEFAULT_DASH = { onMm: 30, offMm: 20 } as const;
export const DEFAULT_BAND_MM = 80;

/**
 * Dashes inside a stretch of solid line. It starts and ends with a gap, every dash has its exact
 * length, and what is left over is shared between the solid line at both ends.
 */
function dashesIn(from: number, to: number, onMm: number, offMm: number): [number, number][] {
  const n = Math.max(0, Math.floor((to - from - offMm) / (onMm + offMm)));
  const start = from + (to - from - (n * onMm + (n + 1) * offMm)) / 2 + offMm;
  return Array.from({ length: n }, (_, i) => [start + i * (onMm + offMm), start + i * (onMm + offMm) + onMm]);
}

/** Dashes along a whole line. On a closed line they are stretched a little, so that a whole number fits. */
function dashesAlong(length: number, closed: boolean, onMm: number, offMm: number): [number, number][] {
  const period = onMm + offMm;
  const n = closed ? Math.max(1, Math.round(length / period)) : Math.ceil(length / period);
  const k = closed ? length / (n * period) : 1;
  return Array.from({ length: n }, (_, i) => [i * period * k, Math.min(length, (i * period + onMm) * k)]);
}

const NONE: readonly Placed[] = [];
const cache = new WeakMap<TrackPath, { readonly spans: readonly Placed[]; readonly ink: readonly Stretch[] }>();

/**
 * The inked stretches of a line, in order. As long as neither the line nor what lies on it changes, this is
 * the same list, however much the rest of the track does. The picture relies on that to redraw only what is new.
 */
export function inkOf(doc: TrackDocument, path: TrackPath): readonly Stretch[] {
  const spans = spansByPath(doc).get(path.id) ?? NONE;
  const known = cache.get(path);
  if (known && known.spans.length === spans.length && known.spans.every((k, i) => k.span === spans[i].span && k.from === spans[i].from && k.to === spans[i].to)) return known.ink;
  const ink = compute(path, spans);
  cache.set(path, { spans, ink });
  return ink;
}

function compute(path: TrackPath, spans: readonly Placed[]): Stretch[] {
  const { length, closed } = path.path;
  if (length <= 0) return [];
  if (spans.length === 0 && !path.dash) return [{ s0: 0, s1: length, widthMm: path.widthMm, loop: closed }];

  /** The parts of an interval that lie on the line. On a closed line it can run over the start. */
  const onLine = (from: number, to: number): [number, number][] => {
    if (!closed) return [[Math.max(0, from), Math.min(length, to)]];
    if (to - from >= length) return [[0, length]];
    const a = ((from % length) + length) % length;
    const b = a + to - from;
    return b <= length ? [[a, b]] : [[a, length], [0, b - length]];
  };

  type Rule = { from: number; to: number; apply: (style: { ink: boolean; width: number; band?: number }) => void };
  const rules: Rule[] = [];
  const rule = (from: number, to: number, apply: Rule['apply']) => {
    for (const [a, b] of onLine(from, to)) if (b - a > EPSILON_MM) rules.push({ from: a, to: b, apply });
  };
  if (path.dash) {
    rule(0, length, (s) => (s.ink = false));
    for (const [a, b] of dashesAlong(length, closed, path.dash.onMm, path.dash.offMm)) rule(a, b, (s) => (s.ink = true));
  }
  // Gaps go last: a gap inside dashes or an inverted stretch is still a gap.
  const order = { width: 0, invert: 1, dash: 2, gap: 3 } as const;
  for (const { span, from, to } of [...spans].sort((a, b) => order[a.span.kind] - order[b.span.kind])) {
    if (span.kind === 'width') rule(from, to, (s) => (s.width = span.widthMm ?? path.widthMm));
    else if (span.kind === 'invert') rule(from, to, (s) => (s.band = Math.max(span.bandMm ?? DEFAULT_BAND_MM, s.width)));
    else if (span.kind === 'gap') rule(from, to, (s) => (s.ink = false));
    else {
      const { onMm, offMm } = span.dash ?? DEFAULT_DASH;
      const dashes = dashesIn(from, to, onMm, offMm);
      const first = dashes.length > 0 ? dashes[0][0] - offMm : (from + to - offMm) / 2;
      const last = dashes.length > 0 ? dashes[dashes.length - 1][1] + offMm : (from + to + offMm) / 2;
      rule(Math.max(first, from), Math.min(last, to), (s) => (s.ink = false));
      for (const [a, b] of dashes) rule(a, b, (s) => (s.ink = true));
    }
  }

  // Walk from one change to the next. Between two changes the style is constant.
  const stops = [...new Set([0, length, ...rules.flatMap((r) => [r.from, r.to])])].sort((a, b) => a - b);
  const out: { s0: number; s1: number; widthMm: number; bandMm?: number }[] = [];
  let active: Rule[] = [];
  let next = 0;
  const byStart = rules.map((r, i) => ({ r, i })).sort((a, b) => a.r.from - b.r.from || a.i - b.i);
  const index = new Map(rules.map((r, i) => [r, i]));
  for (let k = 0; k < stops.length - 1; k++) {
    const [a, b] = [stops[k], stops[k + 1]];
    if (b - a < EPSILON_MM) continue;
    const middle = (a + b) / 2;
    while (next < byStart.length && byStart[next].r.from <= middle) active.push(byStart[next++].r);
    active = active.filter((r) => r.to > middle).sort((x, y) => index.get(x)! - index.get(y)!);
    const style = { ink: true, width: path.widthMm, band: undefined as number | undefined };
    for (const r of active) r.apply(style);
    if (!style.ink && style.band === undefined) continue;
    const last = out[out.length - 1];
    const same = last && last.widthMm === (style.ink ? style.width : 0) && last.bandMm === style.band && a - last.s1 < EPSILON_MM;
    if (same) last.s1 = b;
    else out.push({ s0: a, s1: b, widthMm: style.ink ? style.width : 0, ...(style.band !== undefined ? { bandMm: style.band } : {}) });
  }

  // On a closed line, the last stretch goes on into the first one.
  const [first, last] = [out[0], out[out.length - 1]];
  if (closed && out.length > 1 && first.s0 < EPSILON_MM && last.s1 > length - EPSILON_MM
    && first.widthMm === last.widthMm && first.bandMm === last.bandMm) {
    out.shift();
    last.s1 += first.s1;
  }
  const whole = closed && out.length === 1 && out[0].s1 - out[0].s0 >= length - EPSILON_MM;
  return out.map((s) => ({ ...s, loop: whole }));
}
