/** Puts a track, its measurements and the robot into an SVG on the page. */
import type { TrackDocument } from '@/core/document/types';
import { pathData } from '@/core/export/svg';
import { MITER_LIMIT, type Scene, type SceneNode, type ShapeNode } from '@/core/scene/nodes';
import { type RobotProfile } from '@/core/robot/profile';
import { robotShape } from '@/core/robot/shape';
import { formatDistance } from '@/core/units';
import type { Note } from './track';

const SVG = 'http://www.w3.org/2000/svg';

export function add(parent: Element, name: string, attributes: Readonly<Record<string, string | number>> = {}, text?: string): SVGElement {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}

/** Ink and paper become classes, so the line follows the light and the dark look of the page. */
function paint(doc: TrackDocument, scene: Scene, into: Element): void {
  const names = new Map([[doc.line.color, 'ink'], [doc.board.color, 'paper']]);
  const shape = (n: ShapeNode, to: Element): void => {
    const attributes: Record<string, string | number> = { d: pathData(n.contours) };
    const color = n.stroke?.color ?? n.fill ?? doc.line.color;
    const known = names.get(color);
    attributes.class = `${n.stroke ? 'drawn' : 'filled'}${known ? ` ${known}` : ''}`;
    if (!known) attributes[n.stroke ? 'stroke' : 'fill'] = color;
    if (n.stroke) Object.assign(attributes, { 'stroke-width': n.stroke.widthMm, 'stroke-linejoin': n.stroke.join, 'stroke-miterlimit': MITER_LIMIT });
    add(to, 'path', attributes);
  };
  const draw = (n: SceneNode, i: number): void => {
    if (n.kind === 'shape') shape(n, into);
    else if (n.kind === 'clip') {
      add(add(into, 'clipPath', { id: `page-clip-${i}` }), 'path', { d: pathData([n.outline]) });
      const group = add(into, 'g', { 'clip-path': `url(#page-clip-${i})` });
      for (const child of n.children) shape(child, group);
    } else if (n.kind === 'text') {
      add(into, 'text', {
        class: `label filled ${names.get(n.color) ?? 'ink'}`, transform: `translate(${n.x} ${n.y}) rotate(${n.rotation})`, 'font-size': n.sizeMm, 'text-anchor': n.align,
      }, n.text);
    }
  };
  scene.nodes.forEach(draw);
}

/** Measurements look the same as in the studio. `k` is how many millimetres one pixel stands for. */
function paintNotes(notes: readonly Note[], into: Element, k: number): void {
  const words = (x: number, y: number, text: string, anchor = 'middle') => add(into, 'text', { x, y, 'font-size': 13 * k, 'text-anchor': anchor }, text);
  const line = (x1: number, y1: number, x2: number, y2: number) => add(into, 'path', { d: `M${x1} ${y1}L${x2} ${y2}` });
  for (const n of notes) {
    if (n.kind === 'radius') {
      const { centre: c, to } = n;
      const angle = (Math.atan2(to.y - c.y, to.x - c.x) * 180) / Math.PI;
      line(c.x, c.y, to.x, to.y);
      add(into, 'circle', { cx: c.x, cy: c.y, r: 2.5 * k });
      add(into, 'path', { d: `M${-7 * k} ${-3.5 * k}L0 0L${-7 * k} ${3.5 * k}`, transform: `translate(${to.x} ${to.y}) rotate(${angle})` });
      words(c.x, c.y + (to.y > c.y ? -9 : 19) * k, `R${n.radius}`);
    } else if (n.kind === 'length') {
      const x = n.a.x + 30 * k;
      for (const y of [n.a.y, n.b.y]) line(n.a.x + 11 * k, y, x + 6 * k, y);
      line(x, n.a.y, x, n.b.y);
      words(x + 12 * k, (n.a.y + n.b.y) / 2 + 4.5 * k, formatDistance(n.lengthMm), 'start');
    } else if (n.kind === 'crossing') {
      const [near, far] = [12 * k, 24 * k];
      add(into, 'path', { d: `M${n.at.x + near} ${n.at.y - far}H${n.at.x + far}V${n.at.y - near}` });
      words(n.at.x + 32 * k, n.at.y - 28 * k, '90°', 'start');
    } else {
      const { x, y, w, h } = n.box;
      add(into, 'rect', { x, y, width: w, height: h, class: 'sheet' });
      words(x + 10 * k, y + 20 * k, n.name, 'start');
    }
  }
}

export function drawTrack(svg: SVGSVGElement, doc: TrackDocument, scene: Scene, notes: readonly Note[], k: number): void {
  svg.setAttribute('viewBox', `0 0 ${scene.widthMm} ${scene.heightMm}`);
  svg.replaceChildren();
  paintNotes(notes.filter((n) => n.kind === 'page'), add(svg, 'g', { class: 'notes' }), k);
  paint(doc, scene, svg);
  paintNotes(notes.filter((n) => n.kind !== 'page'), add(svg, 'g', { class: 'notes' }), k);
}

export function drawRobot(svg: SVGSVGElement, robot: RobotProfile): SVGElement {
  const group = add(svg, 'g', { class: 'robot' });
  const { body, wheels, sensors } = robotShape(robot);
  add(group, 'rect', { ...body, class: 'robot-body' });
  for (const w of wheels) add(group, 'rect', { ...w, class: 'robot-wheel' });
  for (const s of sensors) add(group, 'circle', { ...s, class: 'robot-sensor' });
  return group;
}
