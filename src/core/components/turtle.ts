/**
 * Draws a path the way a robot drives it: go forward, bend, turn on the spot.
 *
 * Component shapes are far easier to write and to read like this than as coordinates. It starts at
 * the origin heading along +x. Positive angles turn right.
 */
import { type PathNode, type PathShape, makeNode } from '../geometry/path';
import { type Vec, add, fromAngle, len, sub, toRad } from '../geometry/vec';

export class Turtle {
  private readonly nodes: { x: number; y: number; bulge?: number; radius?: number }[] = [];
  private position: Vec;
  private heading: number;

  constructor(start: Vec = { x: 0, y: 0 }, headingDeg = 0) {
    this.position = start;
    this.heading = toRad(headingDeg);
    this.nodes.push({ x: start.x, y: start.y });
  }

  forward(mm: number): this {
    if (Math.abs(mm) > 1e-6) this.place(add(this.position, fromAngle(this.heading, mm)));
    return this;
  }

  /** Follows a circle of this radius for the given angle. */
  arc(radius: number, degrees: number): this {
    const sweep = toRad(degrees);
    if (Math.abs(sweep) < 1e-9) return this;
    if (radius <= 1e-6) return this.turn(degrees);
    const side = Math.sign(sweep) * (Math.PI / 2);
    const centre = add(this.position, fromAngle(this.heading + side, radius));
    const end = add(centre, fromAngle(this.heading - side + sweep, radius));
    this.nodes[this.nodes.length - 1].bulge = Math.tan(sweep / 4);
    this.heading += sweep;
    this.place(end);
    return this;
  }

  /** Turns on the spot, leaving a corner. */
  turn(degrees: number): this {
    this.heading += toRad(degrees);
    return this;
  }

  /** Draws straight to a point given relative to the start of the drawing. */
  lineTo(x: number, y: number): this {
    const step = sub({ x, y }, this.position);
    if (len(step) > 1e-6) {
      this.heading = Math.atan2(step.y, step.x);
      this.place({ x, y });
    }
    return this;
  }

  /** Rounds the corner at the current position. */
  round(radius: number): this {
    if (radius > 0) this.nodes[this.nodes.length - 1].radius = radius;
    return this;
  }

  get at(): Vec {
    return this.position;
  }

  get headingDeg(): number {
    return (this.heading * 180) / Math.PI;
  }

  private place(p: Vec): void {
    this.position = p;
    this.nodes.push({ x: p.x, y: p.y });
  }

  /** The finished shape. Node ids are positions in the path, so they survive a change of parameters. */
  path(closed = false): PathShape {
    const nodes = [...this.nodes];
    if (closed && nodes.length > 1) {
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-6) nodes.pop();
    }
    return {
      closed,
      nodes: nodes.map((n, i): PathNode =>
        makeNode({ id: `n${i}`, x: n.x, y: n.y, bulge: n.bulge, radius: n.radius }),
      ),
    };
  }
}
