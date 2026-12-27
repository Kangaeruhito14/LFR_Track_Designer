/** Puts a component on the board: parameters and position in, exact paths and connection points out. */
import type { ComponentElement } from '../document/types';
import {
  type PathShape, endHeadings, mapShape, nearestOnPath, resolvePath,
} from '../geometry/path';
import { JOIN_MM } from '../geometry/tolerance';
import { type Vec, rotate, scale, toRad } from '../geometry/vec';
import { cleanParams, componentDef } from './catalog';

/** An open end that another line can connect to. */
export interface Port {
  readonly point: Vec;
  /** Points away from the component, in the direction the next line should leave. */
  readonly heading: Vec;
  /** Which of the component's lines ends here, and which end it is. */
  readonly line: number;
  readonly end: 'start' | 'end';
}

const shapesOf = new WeakMap<ComponentElement, PathShape[]>();

/** The component's lines in board coordinates. Unknown kinds give no lines rather than failing. */
export function componentShapes(element: ComponentElement): PathShape[] {
  let shapes = shapesOf.get(element);
  if (!shapes) {
    const def = componentDef(element.kind);
    const angle = toRad(element.rotation);
    const move = (p: Vec): Vec => {
      const q = rotate(element.mirrored ? { x: p.x, y: -p.y } : p, angle);
      return { x: q.x + element.x, y: q.y + element.y };
    };
    shapes = def
      ? def.build(cleanParams(def, element.params)).map((shape) => mapShape(shape, move, { mirrored: element.mirrored }))
      : [];
    shapesOf.set(element, shapes);
  }
  return shapes;
}

/** Ends that do not already touch another line of the same component. */
export function portsOf(shapes: readonly PathShape[]): Port[] {
  const ports: Port[] = [];
  shapes.forEach((shape, line) => {
    if (shape.closed || shape.nodes.length < 2) return;
    const { start, end } = endHeadings(shape);
    // Only the place. Other values of the node must not travel into whatever is attached here.
    const at = ({ x, y }: Vec): Vec => ({ x, y });
    const candidates: Port[] = [
      { point: at(shape.nodes[0]), heading: scale(start, -1), line, end: 'start' },
      { point: at(shape.nodes[shape.nodes.length - 1]), heading: end, line, end: 'end' },
    ];
    for (const port of candidates) {
      const touches = shapes.some((other, i) => {
        if (i === line) return false;
        const near = nearestOnPath(resolvePath(other), port.point);
        return near !== null && near.distance < JOIN_MM;
      });
      if (!touches) ports.push(port);
    }
  });
  return ports;
}
