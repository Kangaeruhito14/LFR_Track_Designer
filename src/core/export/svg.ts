/** Scenes as SVG: for the canvas, for thumbnails, and as a file at true size. */
import type { ImageAsset, TrackDocument } from '../document/types';
import type { Segment } from '../geometry/segment';
import { segEnd, segStart } from '../geometry/segment';
import * as B from '../geometry/bounds';
import { buildScene } from '../scene/build';
import { type Contour, MITER_LIMIT, type Scene, type SceneNode, polygon } from '../scene/nodes';
import { LINE_HEIGHT, TEXT_FONT } from '../text';
import { trimNumber } from '../units';
import { outlinesOf } from './outline';

/** A thousandth of a millimetre is far finer than any printer. */
const n = (v: number): string => trimNumber(v, 3);
const xy = (p: { x: number; y: number }): string => `${n(p.x)} ${n(p.y)}`;

function segment(seg: Segment): string {
  if (seg.kind === 'line') return `L${xy(seg.b)}`;
  if (seg.kind === 'cubic') return `C${xy(seg.c1)} ${xy(seg.c2)} ${xy(seg.b)}`;
  // SVG cannot draw a full circle as one arc, and nearly full ones are fragile, so split them.
  const parts = Math.abs(seg.sweep) > Math.PI * 1.5 ? 2 : 1;
  const sweep = seg.sweep / parts;
  return Array.from({ length: parts }, (_, i) => {
    const end = segEnd({ ...seg, start: seg.start + i * sweep, sweep });
    return `A${n(seg.r)} ${n(seg.r)} 0 ${Math.abs(sweep) > Math.PI ? 1 : 0} ${sweep > 0 ? 1 : 0} ${xy(end)}`;
  }).join('');
}

const known = new WeakMap<Contour, string>();

function contourData(c: Contour): string {
  let d = known.get(c);
  if (d === undefined) {
    d = c.segs.length === 0 ? '' : `M${xy(segStart(c.segs[0]))}${c.segs.map(segment).join('')}${c.closed ? 'Z' : ''}`;
    known.set(c, d);
  }
  return d;
}

/** The `d` attribute for a set of outlines. */
export const pathData = (contours: readonly Contour[]): string => contours.map(contourData).join('');

/** Text from people ends up in attributes and between tags, so every special character is replaced. */
export const escapeXml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const dataUrl = (asset: ImageAsset): string => `data:${asset.mime};base64,${asset.data}`;

export interface SvgOptions {
  readonly assets?: Readonly<Record<string, ImageAsset>>;
  /** Keeps clip names apart when several pictures share a page. */
  readonly prefix?: string;
}

/** The scene's contents as SVG elements, without the board and without the outer tag. */
export function svgBody(nodes: readonly SceneNode[], options: SvgOptions = {}): string {
  let clips = 0;
  const draw = (node: SceneNode): string => {
    switch (node.kind) {
      case 'shape': {
        const s = node.stroke;
        return `<path d="${pathData(node.contours)}" fill="${node.fill ?? 'none'}"`
          + (s ? ` stroke="${s.color}" stroke-width="${n(s.widthMm)}" stroke-linejoin="${s.join}"${s.join === 'miter' ? ` stroke-miterlimit="${MITER_LIMIT}"` : ''}` : '')
          + (node.opacity !== undefined && node.opacity < 1 ? ` opacity="${n(node.opacity)}"` : '') + '/>';
      }
      case 'clip': {
        const id = `${options.prefix ?? 'c'}${clips++}`;
        return `<clipPath id="${id}"><path d="${pathData([node.outline])}"/></clipPath><g clip-path="url(#${id})">${node.children.map(draw).join('')}</g>`;
      }
      case 'text': {
        const lines = node.text.split('\n').map((line, i) => `<tspan x="0" dy="${i === 0 ? 0 : n(node.sizeMm * LINE_HEIGHT)}">${escapeXml(line) || ' '}</tspan>`);
        return `<text transform="translate(${xy(node)}) rotate(${n(node.rotation)})" font-family="${escapeXml(TEXT_FONT)}" font-size="${n(node.sizeMm)}"`
          + `${node.bold ? ' font-weight="700"' : ''} text-anchor="${node.align}" fill="${node.color}">${lines.join('')}</text>`;
      }
      case 'image': {
        const asset = options.assets && Object.hasOwn(options.assets, node.assetId) ? options.assets[node.assetId] : undefined;
        if (!asset) return '';
        return `<image transform="translate(${xy(node)}) rotate(${n(node.rotation)})${node.mirrored ? ' scale(-1 1)' : ''}" x="${n(-node.widthMm / 2)}" y="${n(-node.heightMm / 2)}"`
          + ` width="${n(node.widthMm)}" height="${n(node.heightMm)}" preserveAspectRatio="none" opacity="${n(node.opacity)}" href="${dataUrl(asset)}"/>`;
      }
    }
  };
  return nodes.map(draw).join('');
}

export interface SvgFileOptions extends SvgOptions {
  readonly title?: string;
  /** Leaves the board colour out, for laying the track over something else. */
  readonly transparent?: boolean;
  /** Shows only this part of the board. */
  readonly area?: B.Bounds;
}

/** A complete SVG document whose size is given in millimetres, so other programs open it at true size. */
export function sceneToSvg(scene: Scene, options: SvgFileOptions = {}): string {
  const a = options.area ?? B.rect(0, 0, scene.widthMm, scene.heightMm);
  const box = [a.minX, a.minY, B.width(a), B.height(a)].map(n);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box[2]}mm" height="${box[3]}mm" viewBox="${box.join(' ')}">`
    + (options.title ? `<title>${escapeXml(options.title)}</title>` : '')
    + (options.transparent ? '' : `<rect width="${n(scene.widthMm)}" height="${n(scene.heightMm)}" fill="${scene.background}"/>`)
    + `${svgBody(scene.nodes, options)}</svg>`;
}

export interface SvgExportOptions {
  readonly transparent?: boolean;
  readonly placementMarks?: boolean;
}

const printed = (doc: TrackDocument, { placementMarks }: SvgExportOptions): Scene => buildScene(doc, { print: true, placementMarks });
const fileOf = (doc: TrackDocument, scene: Scene, { transparent }: SvgExportOptions): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n${sceneToSvg(scene, { title: doc.title, transparent, assets: doc.assets })}\n`;

/** The track as it prints, ready to save. Lines are strokes with their true width. */
export const exportSvg = (doc: TrackDocument, options: SvgExportOptions = {}): string => fileOf(doc, printed(doc, options), options);

/** The same with one filled shape for each colour instead of lines. Null when the outlines cannot be worked out. */
export function exportSvgOutlines(doc: TrackDocument, options: SvgExportOptions = {}): string | null {
  const scene = printed(doc, options);
  const outlines = outlinesOf(scene);
  if (!outlines) return null;
  const shapes = outlines.map(({ color, loops }): SceneNode => ({ kind: 'shape', id: color, contours: loops.map(polygon), fill: color }));
  const only = (kind: SceneNode['kind']) => scene.nodes.filter((x) => x.kind === kind);
  return fileOf(doc, { ...scene, nodes: [...only('image'), ...shapes, ...only('text')] }, options);
}
