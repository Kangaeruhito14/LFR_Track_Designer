/**
 * Reads files saved by the first version of TrackForge.
 *
 * Those files are lists of drawing objects in canvas coordinates, one unit per millimetre, each with
 * its own position, turn and scale. Nothing in them can be trusted: some are known to be damaged.
 */
import { arc, line } from '../geometry/segment';
import { toRad } from '../geometry/vec';
import * as B from '../geometry/bounds';
import { segBounds } from '../geometry/segment';
import type { Contour } from '../scene/nodes';
import { type Affine, IDENTITY, applyAffine, compose, mapContour, scaleOf } from './affine';
import type { Drawing, DrawnMarker, DrawnShape } from './drawing';
import { parsePathData } from './svg-path';
import { colorOf } from './svg-style';

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const n = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const originShare = (v: unknown): number => (v === 'center' ? 0 : v === 'right' || v === 'bottom' ? -0.5 : 0.5);

const MOST_SHAPES = 4000;

/** Is this the content of an old file, wrapped or bare? */
export function legacyObjects(input: unknown): { objects: unknown[]; widthMm?: number; heightMm?: number } | null {
  if (!isObject(input) || 'format' in input) return null;
  const canvas = isObject(input.canvas) ? input.canvas : isObject(input.design) ? input.design : input;
  if (!Array.isArray(canvas.objects)) return null;
  const meta = isObject(input.meta) ? input.meta : input;
  const size = (...keys: string[]) => keys.map((k) => meta[k]).find((v): v is number => typeof v === 'number' && v >= 50 && v <= 50_000);
  return { objects: canvas.objects, widthMm: size('canvasWidth', 'canvas_width', 'widthMm'), heightMm: size('canvasHeight', 'canvas_height', 'heightMm') };
}

/** From the object's own coordinates, with its middle at (0, 0), to its parent's. */
function placeOf(o: Raw): Affine {
  const angle = toRad(n(o.angle));
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const sx = n(o.scaleX, 1) * (o.flipX === true ? -1 : 1);
  const sy = n(o.scaleY, 1) * (o.flipY === true ? -1 : 1);
  const turned: Affine = [cos * sx, sin * sx, -sin * sy, cos * sy, 0, 0];
  const stroke = n(o.strokeWidth);
  const toMiddle = applyAffine([cos, sin, -sin, cos, 0, 0], {
    x: originShare(o.originX) * (n(o.width) + stroke) * Math.abs(n(o.scaleX, 1)),
    y: originShare(o.originY) * (n(o.height) + stroke) * Math.abs(n(o.scaleY, 1)),
  });
  return [turned[0], turned[1], turned[2], turned[3], n(o.left) + toMiddle.x, n(o.top) + toMiddle.y];
}

/** Moves contours so that the middle of their box is at (0, 0), as the old editor did. */
function centred(contours: Contour[]): Contour[] {
  const box = contours.flatMap((c) => c.segs).reduce((b, s) => B.union(b, segBounds(s)), B.EMPTY);
  if (B.isEmpty(box)) return contours;
  const c = B.center(box);
  return contours.map((x) => mapContour(x, [1, 0, 0, 1, -c.x, -c.y]));
}

/** `null` when the object is damaged. */
function contoursOf(o: Raw): Contour[] | null {
  const kind = String(o.type).toLowerCase();
  if (kind === 'path') {
    const commands = list(o.path);
    // Every command must be a letter with numbers. A damaged file has gaps in the middle.
    const sound = commands.length > 1 && commands.every((c) => Array.isArray(c) && typeof c[0] === 'string' && /^[A-Za-z]$/.test(c[0])
      && c.length <= 8 && c.slice(1).every((v) => typeof v === 'number' && Number.isFinite(v)));
    if (!sound) return null;
    return centred(parsePathData(commands.map((c) => (c as unknown[]).join(' ')).join(' ')));
  }
  if (kind === 'line') {
    const [x, y] = [(n(o.x1) + n(o.x2)) / 2, (n(o.y1) + n(o.y2)) / 2];
    return [{ closed: false, segs: [line({ x: n(o.x1) - x, y: n(o.y1) - y }, { x: n(o.x2) - x, y: n(o.y2) - y })] }];
  }
  if (kind === 'polyline' || kind === 'polygon') {
    const p = list(o.points).filter(isObject).map((q) => ({ x: n(q.x), y: n(q.y) }));
    if (p.length < 2) return null;
    const segs = p.slice(1).map((q, i) => line(p[i], q));
    if (kind === 'polygon') segs.push(line(p[p.length - 1], p[0]));
    return centred([{ closed: kind === 'polygon', segs }]);
  }
  if (kind === 'circle') {
    const r = n(o.radius);
    return r > 0 ? [{ closed: true, segs: [arc({ x: 0, y: 0 }, r, 0, Math.PI), arc({ x: 0, y: 0 }, r, Math.PI, Math.PI)] }] : null;
  }
  if (kind === 'rect') {
    const [w, h] = [n(o.width) / 2, n(o.height) / 2];
    const p = [{ x: -w, y: -h }, { x: w, y: -h }, { x: w, y: h }, { x: -w, y: h }];
    return w > 0 && h > 0 ? [{ closed: true, segs: p.map((a, i) => line(a, p[(i + 1) % 4])) }] : null;
  }
  return [];
}

export function readLegacy(input: unknown): Drawing | null {
  const file = legacyObjects(input);
  if (!file) return null;
  const shapes: DrawnShape[] = [];
  const markers: DrawnMarker[] = [];
  let damaged = 0;
  let texts = 0;

  const visit = (o: unknown, m: Affine, depth: number): void => {
    if (!isObject(o) || o.visible === false || depth > 20 || shapes.length >= MOST_SHAPES) return;
    const here = compose(m, placeOf(o));
    const kind = String(o.type).toLowerCase();
    const data = isObject(o.data) ? o.data : {};
    if (kind === 'group') {
      if (data.type === 'marker' && (data.markerType === 'start' || data.markerType === 'finish')) {
        const c = applyAffine(here, { x: 0, y: 0 });
        const k = scaleOf(here);
        markers.push({
          kind: data.markerType, at: c, rotation: (Math.atan2(here[1], here[0]) * 180) / Math.PI,
          alongMm: Math.min(n(o.width, 100), n(o.height, 100)) * k, acrossMm: Math.max(n(o.width, 100), n(o.height, 100)) * k,
        });
        return;
      }
      for (const child of list(o.objects)) visit(child, here, depth + 1);
      return;
    }
    if (kind.includes('text')) {
      texts++;
      return;
    }
    const contours = contoursOf(o);
    if (!contours || contours.length === 0) {
      if (contours === null) damaged++;
      return;
    }
    const placed = contours.map((c) => mapContour(c, here));
    const fill = typeof o.fill === 'string' ? colorOf(o.fill) ?? undefined : undefined;
    const color = typeof o.stroke === 'string' ? colorOf(o.stroke) : null;
    const width = n(o.strokeWidth, 1) * (o.strokeUniform === true ? 1 : scaleOf(here));
    if (!fill && !color) return;
    shapes.push({
      contours: placed,
      ...(fill ? { fill } : {}),
      ...(color && width > 0 ? {
        stroke: { color, widthMm: width, cap: o.strokeLineCap === 'round' ? 'round' as const : 'flat' as const, join: o.strokeLineJoin === 'round' ? 'round' as const : 'sharp' as const },
      } : {}),
    });
  };
  for (const o of file.objects) visit(o, IDENTITY, 0);

  // Old files do not always say how large the board was. Then the drawing decides.
  const box = shapes.flatMap((s) => s.contours).flatMap((c) => c.segs).reduce((b, s) => B.union(b, segBounds(s)), B.EMPTY);
  const round = (v: number) => Math.max(500, Math.ceil((v + 100) / 100) * 100);
  const sized = file.widthMm !== undefined && file.heightMm !== undefined;
  const notes: string[] = [];
  if (damaged > 0) notes.push(`${damaged} ${damaged === 1 ? 'object is' : 'objects are'} damaged in the file and could not be read.`);
  if (texts > 0) notes.push(`${texts} ${texts === 1 ? 'text was' : 'texts were'} left out. Add them again with the text tool.`);
  if (!sized) notes.push('The file does not say how large the board was, so the size was taken from the drawing.');
  return {
    widthMm: file.widthMm ?? (B.isEmpty(box) ? 2400 : round(box.maxX)), heightMm: file.heightMm ?? (B.isEmpty(box) ? 1200 : round(box.maxY)),
    unitMm: null, shapes, markers, notes,
  };
}
