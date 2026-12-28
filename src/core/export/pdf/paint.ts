/** The drawing commands of a PDF page, made from a scene. Everything is in millimetres with y down. */
import { type Segment, arcToCubics, segStart } from '../../geometry/segment';
import type { Vec } from '../../geometry/vec';
import { toRad } from '../../geometry/vec';
import { type Contour, MITER_LIMIT, type SceneNode, type TextNode } from '../../scene/nodes';
import { LINE_HEIGHT, lineWidth } from '../../text';
import { trimNumber } from '../../units';
import type { TextPicture } from './pictures';
import { literal, toWinAnsi } from './strings';

export const num = (v: number): string => trimNumber(v, 3);
const xy = (p: Vec): string => `${num(p.x)} ${num(p.y)}`;

/** Greys are written as grey, so that a print shop's black is black ink and not a mix of four. */
function color(hex: string, fill: boolean): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const part = (v: number) => trimNumber(v, 4);
  return r === g && g === b ? `${part(r)} ${fill ? 'g' : 'G'}` : `${part(r)} ${part(g)} ${part(b)} ${fill ? 'rg' : 'RG'}`;
}

function segment(seg: Segment): string {
  if (seg.kind === 'line') return `${xy(seg.b)} l`;
  if (seg.kind === 'cubic') return `${xy(seg.c1)} ${xy(seg.c2)} ${xy(seg.b)} c`;
  return arcToCubics(seg).map(segment).join('\n');
}

const outline = (contours: readonly Contour[]): string =>
  contours.filter((c) => c.segs.length > 0).map((c) => `${xy(segStart(c.segs[0]))} m\n${c.segs.map(segment).join('\n')}${c.closed ? '\nh' : ''}`).join('\n');

/** Pictures by name, prepared before painting starts. */
export interface Prepared {
  readonly images: ReadonlyMap<string, string>;
  readonly texts: ReadonlyMap<TextNode, { readonly name: string; readonly picture: TextPicture }>;
}

/** A page's worth of commands. `opacities` collects the transparency settings that were used. */
export function paint(nodes: readonly SceneNode[], prepared: Prepared, opacities: Set<number>): string {
  const out: string[] = [];

  /** Runs commands with a transparency and puts everything back afterwards. */
  const faded = (opacity: number | undefined, commands: string[]) => {
    if (opacity === undefined || opacity >= 1) {
      out.push(...commands);
      return;
    }
    const value = Math.max(0, Math.round(opacity * 1000));
    opacities.add(value);
    out.push('q', `/O${value} gs`, ...commands, 'Q');
  };

  /** Puts a picture with its top left corner `left`, `top` away from a point, turned about that point. A negative width mirrors it. */
  const picture = (name: string, at: Vec, rotation: number, left: number, top: number, w: number, h: number): string[] => {
    const [cos, sin] = [Math.cos(toRad(rotation)), Math.sin(toRad(rotation))];
    // A PDF picture is one unit wide and high, with its origin at the bottom left and y up.
    const ox = at.x + left * cos - (top + h) * sin;
    const oy = at.y + left * sin + (top + h) * cos;
    const m = [w * cos, w * sin, h * sin, -h * cos].map((v) => trimNumber(v, 5));
    return ['q', `${m.join(' ')} ${num(ox)} ${num(oy)} cm`, `/${name} Do`, 'Q'];
  };

  const draw = (node: SceneNode): void => {
    switch (node.kind) {
      case 'shape': {
        const { fill, stroke } = node;
        const d = outline(node.contours);
        if (!d || (!fill && !stroke)) return;
        faded(node.opacity, [
          ...(fill ? [color(fill, true)] : []),
          ...(stroke ? [color(stroke.color, false), `${num(stroke.widthMm)} w ${stroke.join === 'round' ? 1 : 0} j`] : []),
          d,
          fill && stroke ? 'B' : fill ? 'f' : 'S',
        ]);
        return;
      }
      case 'clip':
        out.push('q', outline([node.outline]), 'W n');
        node.children.forEach(draw);
        out.push('Q');
        return;
      case 'image': {
        const name = prepared.images.get(node.assetId);
        const w = node.mirrored ? -node.widthMm : node.widthMm;
        if (name) faded(node.opacity, picture(name, node, node.rotation, -w / 2, -node.heightMm / 2, w, node.heightMm));
        return;
      }
      case 'text': {
        const drawn = prepared.texts.get(node);
        if (drawn) {
          const p = drawn.picture;
          out.push(...picture(drawn.name, node, node.rotation, -p.anchorX, -p.anchorY, p.widthMm, p.heightMm));
          return;
        }
        const [cos, sin] = [Math.cos(toRad(node.rotation)), Math.sin(toRad(node.rotation))];
        const matrix = [cos, sin, sin, -cos].map((v) => trimNumber(v, 6)).join(' ');
        out.push('BT', `/${node.bold ? 'B' : 'R'} ${num(node.sizeMm)} Tf`, color(node.color, true));
        node.text.split('\n').forEach((line, i) => {
          const bytes = toWinAnsi(line);
          if (!bytes) return;
          const w = lineWidth(line, node.sizeMm, node.bold);
          const along = node.align === 'start' ? 0 : node.align === 'middle' ? -w / 2 : -w;
          const down = i * node.sizeMm * LINE_HEIGHT;
          out.push(`${matrix} ${num(node.x + along * cos - down * sin)} ${num(node.y + along * sin + down * cos)} Tm`, `${literal(bytes)} Tj`);
        });
        out.push('ET');
      }
    }
  };

  out.push(`${MITER_LIMIT} M 0 J`);
  nodes.forEach(draw);
  return out.join('\n');
}
