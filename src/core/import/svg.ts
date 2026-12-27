/** Reads SVG files from Illustrator, Inkscape, Figma and this program. */
import type { Dash, LineCap } from '../document/types';
import { arc, line } from '../geometry/segment';
import { type Vec, toRad } from '../geometry/vec';
import type { Contour } from '../scene/nodes';
import { type Affine, IDENTITY, compose, mapContour, scaleOf } from './affine';
import type { Drawing, DrawnShape } from './drawing';
import { parsePathData, svgArc } from './svg-path';
import { type Style, colorOf, lengthOf, parseCss, styleOf } from './svg-style';
import { type XmlNode, parseXml } from './xml';

const MM_PER_PX = 25.4 / 96;
/** More shapes than this are a picture, not a track. */
const MOST_SHAPES = 4000;

const numbersIn = (text: string | undefined): number[] =>
  (text?.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []).map(Number);

/** The `transform` attribute: any number of steps, applied from right to left. */
export function parseTransform(text: string | undefined): Affine {
  let m: Affine = IDENTITY;
  for (const [, name, body] of (text ?? '').matchAll(/([a-zA-Z]+)\s*\(([^()]*)\)/g)) {
    const v = numbersIn(body);
    const [a = 0, b, c] = v;
    const [cos, sin] = [Math.cos(toRad(a)), Math.sin(toRad(a))];
    const step: Affine | null = name === 'matrix' && v.length === 6 ? [v[0], v[1], v[2], v[3], v[4], v[5]]
      : name === 'translate' ? [1, 0, 0, 1, a, b ?? 0]
      : name === 'scale' ? [a, 0, 0, b ?? a, 0, 0]
      : name === 'rotate' ? compose(compose([1, 0, 0, 1, b ?? 0, c ?? 0], [cos, sin, -sin, cos, 0, 0]), [1, 0, 0, 1, -(b ?? 0), -(c ?? 0)])
      : name === 'skewX' ? [1, 0, Math.tan(toRad(a)), 1, 0, 0]
      : name === 'skewY' ? [1, Math.tan(toRad(a)), 0, 1, 0, 0] : null;
    if (step) m = compose(m, step);
  }
  return m;
}

/** A basic shape in its own coordinates. */
function contoursOf(node: XmlNode): Contour[] {
  const v = (key: string): number => lengthOf(node.attributes.get(key))?.px ?? 0;
  const chain = (points: readonly Vec[], closed: boolean): Contour[] => {
    const segs = points.slice(1).map((p, i) => line(points[i], p));
    if (closed && points.length > 2) segs.push(line(points[points.length - 1], points[0]));
    return segs.length > 0 ? [{ segs, closed }] : [];
  };
  switch (node.name) {
    case 'path':
      return parsePathData(node.attributes.get('d') ?? '');
    case 'line':
      return chain([{ x: v('x1'), y: v('y1') }, { x: v('x2'), y: v('y2') }], false);
    case 'polyline':
    case 'polygon': {
      const n = numbersIn(node.attributes.get('points'));
      return chain(Array.from({ length: Math.floor(n.length / 2) }, (_, i) => ({ x: n[2 * i], y: n[2 * i + 1] })), node.name === 'polygon');
    }
    case 'circle':
    case 'ellipse': {
      const c = { x: v('cx'), y: v('cy') };
      const [rx, ry] = node.name === 'circle' ? [v('r'), v('r')] : [v('rx'), v('ry')];
      if (rx <= 0 || ry <= 0) return [];
      if (rx === ry) return [{ closed: true, segs: [arc(c, rx, 0, Math.PI), arc(c, rx, Math.PI, Math.PI)] }];
      const [a, b] = [{ x: c.x + rx, y: c.y }, { x: c.x - rx, y: c.y }];
      return [{ closed: true, segs: [...svgArc(a, rx, ry, 0, false, true, b), ...svgArc(b, rx, ry, 0, false, true, a)] }];
    }
    case 'rect': {
      const [x, y, w, h] = [v('x'), v('y'), v('width'), v('height')];
      if (w <= 0 || h <= 0) return [];
      const [gx, gy] = [lengthOf(node.attributes.get('rx')), lengthOf(node.attributes.get('ry'))];
      const rx = Math.min(gx?.px ?? gy?.px ?? 0, w / 2);
      const ry = Math.min(gy?.px ?? gx?.px ?? 0, h / 2);
      if (rx <= 0 || ry <= 0) return chain([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], true);
      const p: Vec[] = [[rx, 0], [w - rx, 0], [w, ry], [w, h - ry], [w - rx, h], [rx, h], [0, h - ry], [0, ry]].map(([a, b]) => ({ x: x + a, y: y + b }));
      const segs = p.flatMap((a, i) => (i % 2 === 0 ? [line(a, p[i + 1])] : svgArc(a, rx, ry, 0, false, true, p[(i + 1) % 8])));
      return [{ closed: true, segs }];
    }
    default:
      return [];
  }
}

function strokeOf(style: Style, scale: number): DrawnShape['stroke'] {
  const color = colorOf(style.stroke, colorOf(style.color) ?? undefined);
  const width = style['stroke-width'] === undefined ? 1 : lengthOf(style['stroke-width'])?.px ?? 1;
  if (!color || width <= 0) return undefined;
  const cap: LineCap = style['stroke-linecap'] === 'round' ? 'round' : style['stroke-linecap'] === 'square' ? 'square' : 'flat';
  const pattern = numbersIn(style['stroke-dasharray']).map((n) => n * scale);
  const dash: Dash | undefined = pattern.length > 0 && pattern[0] > 0 && (pattern[1] ?? pattern[0]) > 0
    ? { onMm: pattern[0], offMm: pattern[1] ?? pattern[0] } : undefined;
  return { color, widthMm: width * scale, cap, join: style['stroke-linejoin'] === 'round' ? 'round' : 'sharp', ...(dash ? { dash } : {}) };
}

/** Size on paper, and the transform from the drawing's units to millimetres. */
function pageOf(root: XmlNode, source: string): { widthMm: number; heightMm: number; sized: boolean; toMm: Affine; notes: string[] } {
  const [w, h] = [lengthOf(root.attributes.get('width')), lengthOf(root.attributes.get('height'))];
  const box = numbersIn(root.attributes.get('viewBox'));
  const hasBox = box.length === 4 && box[2] > 0 && box[3] > 0;
  // Illustrator counts 72 units to the inch, and every other program counts 96.
  const illustrator = /Adobe Illustrator|<!--\s*Generator:\s*Adobe/i.test(source.slice(0, 2000));
  const real = (l: typeof w) => l !== null && l.unit !== '' && l.unit !== 'px';
  const sized = real(w) || real(h);
  const perPx = !sized && illustrator ? 25.4 / 72 : MM_PER_PX;
  const [bw, bh] = hasBox ? [box[2], box[3]] : [w?.px ?? 1000, h?.px ?? 1000];
  const widthMm = (w?.px ?? (h ? (h.px * bw) / bh : bw)) * perPx;
  const heightMm = (h?.px ?? (w ? (w.px * bh) / bw : bh)) * perPx;
  // Like a browser: keep the proportions, and put the drawing in the middle.
  const k = Math.min(widthMm / bw, heightMm / bh);
  const [x, y] = hasBox ? [box[0], box[1]] : [0, 0];
  const notes = sized ? [] : [`The file does not say how large it is. It was read as ${illustrator ? '72' : '96'} units per inch, so check the size.`];
  return { widthMm, heightMm, sized, notes, toMm: [k, 0, 0, k, (widthMm - bw * k) / 2 - x * k, (heightMm - bh * k) / 2 - y * k] };
}

/** Null when the text is not an SVG file. */
export function readSvg(source: string): Drawing | null {
  const root = parseXml(source);
  if (!root || root.name !== 'svg') return null;
  const page = pageOf(root, source);
  const shapes: DrawnShape[] = [];
  const left = { text: 0, image: 0 };
  const css: string[] = [];
  const byId = new Map<string, XmlNode>();
  const collect = (node: XmlNode) => {
    if (node.name === 'style') css.push(node.text);
    const id = node.attributes.get('id');
    if (id && !byId.has(id)) byId.set(id, node);
    node.children.forEach(collect);
  };
  collect(root);
  const rules = parseCss(css.join('\n'));

  const visit = (node: XmlNode, m: Affine, inherited: Style, copies: number): void => {
    if (shapes.length >= MOST_SHAPES) return;
    const style = styleOf(node, inherited, rules);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const here = compose(m, parseTransform(node.attributes.get('transform')));
    switch (node.name) {
      case 'svg':
      case 'g':
      case 'a':
        for (const child of node.children) visit(child, here, style, copies);
        return;
      case 'use': {
        const target = byId.get((node.attributes.get('href') ?? node.attributes.get('xlink:href') ?? '').replace(/^#/, ''));
        // A copy of a copy of a copy could go on for ever.
        if (!target || copies > 4) return;
        const v = (key: string) => lengthOf(node.attributes.get(key))?.px ?? 0;
        const moved = compose(here, [1, 0, 0, 1, v('x'), v('y')]);
        if (target.name === 'symbol') for (const child of target.children) visit(child, moved, style, copies + 1);
        else visit(target, moved, style, copies + 1);
        return;
      }
      case 'text':
        left.text++;
        return;
      case 'image':
        left.image++;
        return;
      default: {
        const contours = contoursOf(node).map((c) => mapContour(c, here));
        if (contours.length === 0) return;
        const fill = node.name === 'line' ? undefined : colorOf(style.fill ?? '#000000', colorOf(style.color) ?? undefined) ?? undefined;
        const stroke = strokeOf(style, scaleOf(here));
        if (fill || stroke) shapes.push({ contours, ...(fill ? { fill } : {}), ...(stroke ? { stroke } : {}) });
      }
    }
  };
  for (const child of root.children) visit(child, page.toMm, styleOf(root, {}, rules), 0);

  const notes = [...page.notes];
  if (left.text > 0) notes.push(`${left.text} ${left.text === 1 ? 'text was' : 'texts were'} left out. Add them again with the text tool.`);
  if (left.image > 0) notes.push(`${left.image} embedded ${left.image === 1 ? 'picture was' : 'pictures were'} left out.`);
  if (shapes.length >= MOST_SHAPES) notes.push(`Only the first ${MOST_SHAPES} shapes were read.`);
  return { widthMm: page.widthMm, heightMm: page.heightMm, sized: page.sized, shapes, markers: [], notes };
}
