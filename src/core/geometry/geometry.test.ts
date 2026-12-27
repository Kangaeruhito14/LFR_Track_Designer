import { describe, expect, it } from 'vitest';
import { crossings, insideOutline, selfCrossings } from './intersect';
import {
  type PathNode, type PathShape, anchorToS, flattenPath, mapShape, nearestOnPath, pointAtS, resolvePath,
  reversePath, sToAnchor, slicePath,
} from './path';
import {
  type ArcSeg, arcFromBulge, arcFromTangent, arcThrough, arcToCubics, cubic, curvatureAt, line, mapSeg, paramAtLength,
  pointAt, segBounds, segEnd, segLength, segStart, sliceSeg, splitSeg, tangentAt, tightest,
} from './segment';
import { dist, len, rotateAbout, sub, toRad, vec } from './vec';

const node = (id: string, x: number, y: number, extra: Partial<PathNode> = {}): PathNode => ({ id, x, y, ...extra });
const open = (...nodes: PathNode[]): PathShape => ({ nodes, closed: false });
const loop = (...nodes: PathNode[]): PathShape => ({ nodes, closed: true });

/** Small repeatable random source, so a failing case can be reproduced. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('arcs', () => {
  it('bulge 1 is a half circle that bends right', () => {
    const seg = arcFromBulge(vec(0, 0), vec(200, 0), 1) as ArcSeg;
    expect(seg.r).toBeCloseTo(100, 9);
    expect(segLength(seg)).toBeCloseTo(Math.PI * 100, 9);
    // It turns right all the way, so it has to leave up the screen and come back down.
    expect(pointAt(seg, 0.5).y).toBeCloseTo(-100, 9);
    expect(curvatureAt(seg, 0.3)).toBeCloseTo(0.01, 12);
  });

  it('ends exactly where it was asked to, for shallow and deep arcs of both signs', () => {
    for (const bulge of [-3, -1, -0.2, 0.05, 0.4142, 1, 2.4]) {
      const seg = arcFromBulge(vec(10, 20), vec(-70, 95), bulge);
      expect(dist(segStart(seg), vec(10, 20))).toBeLessThan(1e-9);
      expect(dist(segEnd(seg), vec(-70, 95))).toBeLessThan(1e-9);
    }
  });

  it('leaves along the tangent it was given', () => {
    const heading = vec(1, 0);
    const seg = arcFromTangent(vec(0, 0), heading, vec(100, 100));
    expect(len(sub(tangentAt(seg, 0), heading))).toBeLessThan(1e-9);
    expect((seg as ArcSeg).r).toBeCloseTo(100, 9);
  });

  it('passes through three points in order', () => {
    const seg = arcThrough(vec(0, 0), vec(100, -100), vec(200, 0))!;
    expect(seg.r).toBeCloseTo(100, 9);
    expect(dist(pointAt(seg, 0.5), vec(100, -100))).toBeLessThan(1e-9);
    expect(arcThrough(vec(0, 0), vec(5, 0), vec(9, 0))).toBeNull();
  });

  it('keeps its radius and direction through rotation and mirroring', () => {
    const seg = arcFromBulge(vec(0, 0), vec(100, 0), 0.5) as ArcSeg;
    const turned = mapSeg(seg, (p) => rotateAbout(p, vec(7, 9), toRad(33))) as ArcSeg;
    expect(turned.r).toBeCloseTo(seg.r, 9);
    expect(turned.sweep).toBeCloseTo(seg.sweep, 9);
    const mirrored = mapSeg(seg, (p) => vec(p.x, -p.y)) as ArcSeg;
    expect(mirrored.sweep).toBeCloseTo(-seg.sweep, 9);
    expect(dist(segEnd(mirrored), vec(100, 0))).toBeLessThan(1e-9);
  });

  it('becomes Béziers that stay within a micrometre', () => {
    const seg = arcFromBulge(vec(0, 0), vec(1000, 0), 1) as ArcSeg;
    for (const piece of arcToCubics(seg)) {
      for (let t = 0; t <= 1; t += 0.1) expect(Math.abs(dist(pointAt(piece, t), seg.c) - seg.r)).toBeLessThan(0.003);
    }
  });
});

describe('Béziers', () => {
  const seg = cubic(vec(0, 0), vec(120, 0), vec(200, 80), vec(200, 200));

  it('measures its length as closely as dense sampling does', () => {
    let sampled = 0;
    for (let i = 0; i < 20000; i++) sampled += dist(pointAt(seg, i / 20000), pointAt(seg, (i + 1) / 20000));
    expect(segLength(seg)).toBeCloseTo(sampled, 4);
  });

  it('finds the parameter at a given distance', () => {
    const total = segLength(seg);
    for (const f of [0, 0.1, 0.5, 0.77, 1]) {
      const t = paramAtLength(seg, total * f);
      expect(segLength(t > 0 ? sliceSeg(seg, 0, t) : line(vec(0, 0), vec(0, 0)))).toBeCloseTo(total * f, 4);
    }
  });

  it('splits without moving', () => {
    const [head, tail] = splitSeg(seg, 0.3);
    expect(dist(pointAt(head, 0.5), pointAt(seg, 0.15))).toBeLessThan(1e-9);
    expect(dist(pointAt(tail, 0.5), pointAt(seg, 0.65))).toBeLessThan(1e-9);
  });

  it('finds the tightest bend without being asked where to look', () => {
    const found = tightest(seg);
    let sampled = Infinity;
    for (let i = 0; i <= 50000; i++) sampled = Math.min(sampled, 1 / Math.abs(curvatureAt(seg, i / 50000)));
    expect(found.radius).toBeCloseTo(sampled, 3);
  });

  it('reports exact extents', () => {
    const b = segBounds(cubic(vec(0, 0), vec(0, 100), vec(100, 100), vec(100, 0)));
    expect(b.maxY).toBeCloseTo(75, 9);
  });
});

describe('rounded corners', () => {
  it('uses an exact arc of the radius asked for', () => {
    const path = resolvePath(open(node('a', 0, 0), node('b', 300, 0, { radius: 50 }), node('c', 300, 300)));
    expect(path.length).toBeCloseTo(250 + 250 + (Math.PI / 2) * 50, 9);
    expect(path.corners).toHaveLength(1);
    expect(path.corners[0].radius).toBeCloseTo(50, 9);
    expect(path.corners[0].turn).toBeCloseTo(Math.PI / 2, 9);
  });

  it('rounds an acute corner', () => {
    const path = resolvePath(open(node('a', 0, 0), node('b', 400, 0, { radius: 20 }), node('c', 0, 100)));
    expect(path.corners[0].radius).toBeCloseTo(20, 9);
    const arcs = path.pieces.filter((p) => p.fillet);
    expect(arcs).toHaveLength(1);
    // The arc meets both straights without a kink.
    expect(dist(tangentAt(path.pieces[0].seg, 1), tangentAt(arcs[0].seg, 0))).toBeLessThan(1e-9);
    expect(dist(tangentAt(arcs[0].seg, 1), tangentAt(path.pieces[2].seg, 0))).toBeLessThan(1e-9);
  });

  it('says so when neighbouring corners leave no room', () => {
    const path = resolvePath(
      open(node('a', 0, 0), node('b', 300, 0, { radius: 100 }), node('c', 300, 100, { radius: 100 }), node('d', 0, 100)),
    );
    for (const corner of path.corners) {
      expect(corner.requested).toBe(100);
      expect(corner.radius).toBeCloseTo(50, 9);
    }
  });

  it('closes a rounded rectangle, starting in the middle of its first corner', () => {
    const r = 80;
    const shape = loop(
      node('a', 0, 0, { radius: r }), node('b', 600, 0, { radius: r }),
      node('c', 600, 400, { radius: r }), node('d', 0, 400, { radius: r }),
    );
    const path = resolvePath(shape);
    expect(path.length).toBeCloseTo(2 * (600 + 400) - 8 * r + 2 * Math.PI * r, 9);
    expect(path.corners).toHaveLength(4);
    expect(dist(pointAtS(path, 0).point, pointAtS(path, path.length).point)).toBeLessThan(1e-9);
    const poly = flattenPath(path);
    expect(dist(poly.points[0], poly.points[poly.points.length - 1])).toBeLessThan(1e-9);
  });

  it('leaves a sharp corner sharp and records it', () => {
    const path = resolvePath(open(node('a', 0, 0), node('b', 100, 0), node('c', 0, 50)));
    expect(path.corners[0].radius).toBe(0);
    expect(Math.abs(path.corners[0].turn)).toBeGreaterThan(Math.PI / 2);
  });
});

describe('paths', () => {
  const shape = open(
    node('a', 0, 0), node('b', 200, 0, { radius: 40 }), node('c', 200, 200, { bulge: 0.6 }),
    node('d', 500, 200, { out: vec(120, 0) }), node('e', 700, 500, { in: vec(0, -120) }),
  );

  it('keeps attachments through a round trip', () => {
    const path = resolvePath(shape);
    for (let s = 0; s <= path.length; s += 13) expect(anchorToS(shape, sToAnchor(shape, s))).toBeCloseTo(s, 6);
  });

  it('does not move an attachment when a distant node moves', () => {
    const at = sToAnchor(shape, 90);
    const moved: PathShape = { ...shape, nodes: shape.nodes.map((n) => (n.id === 'e' ? { ...n, x: 900, y: 900 } : n)) };
    const before = pointAtS(resolvePath(shape), anchorToS(shape, at)).point;
    const after = pointAtS(resolvePath(moved), anchorToS(moved, at)).point;
    expect(dist(before, after)).toBeLessThan(1e-9);
  });

  it('slices to exactly the length asked for', () => {
    const path = resolvePath(shape);
    for (const [a, b] of [[0, 50], [150, 420], [300, path.length]]) {
      const total = slicePath(path, a, b).reduce((sum, seg) => sum + segLength(seg), 0);
      expect(total).toBeCloseTo(b - a, 3);
    }
  });

  it('slices across the start of a closed path', () => {
    const ring = loop(node('a', 0, 0), node('b', 100, 0), node('c', 100, 100), node('d', 0, 100));
    const segs = slicePath(resolvePath(ring), 380, 420);
    expect(segs.reduce((sum, seg) => sum + segLength(seg), 0)).toBeCloseTo(40, 9);
    expect(dist(segStart(segs[0]), vec(0, 20))).toBeLessThan(1e-9);
    expect(dist(segEnd(segs[segs.length - 1]), vec(20, 0))).toBeLessThan(1e-9);
  });

  it('is the same line when reversed', () => {
    const a = resolvePath(shape);
    const b = resolvePath(reversePath(shape));
    expect(b.length).toBeCloseTo(a.length, 9);
    for (let s = 0; s <= a.length; s += 37) {
      expect(dist(pointAtS(a, s).point, pointAtS(b, a.length - s).point)).toBeLessThan(1e-5);
    }
  });

  it('reverses closed paths with arcs too', () => {
    const ring = loop(node('a', 0, 0, { bulge: 1 }), node('b', 100, 0), node('c', 100, 80, { bulge: 1 }), node('d', 0, 80));
    const back = resolvePath(reversePath(ring));
    expect(back.length).toBeCloseTo(resolvePath(ring).length, 9);
    expect(back.bounds.minY).toBeCloseTo(resolvePath(ring).bounds.minY, 9);
  });

  it('keeps every length when moved, turned and mirrored', () => {
    const a = resolvePath(shape);
    const b = resolvePath(mapShape(shape, (p) => vec(-p.x + 40, p.y - 3), { mirrored: true }));
    const c = resolvePath(mapShape(shape, (p) => rotateAbout(p, vec(50, 50), 1.1)));
    expect(b.length).toBeCloseTo(a.length, 9);
    expect(c.length).toBeCloseTo(a.length, 9);
  });

  it('finds the nearest point', () => {
    const path = resolvePath(shape);
    const near = nearestOnPath(path, vec(100, 30))!;
    expect(near.s).toBeCloseTo(100, 9);
    expect(near.distance).toBeCloseTo(30, 9);
  });

  it('never lets the flattened line leave the true curve by more than the stated tolerance', () => {
    const path = resolvePath(shape);
    const poly = flattenPath(path);
    for (let i = 0; i < poly.points.length - 1; i++) {
      const m = vec((poly.points[i].x + poly.points[i + 1].x) / 2, (poly.points[i].y + poly.points[i + 1].y) / 2);
      expect(nearestOnPath(path, m)!.distance).toBeLessThan(0.021);
    }
  });

  it('survives random paths (200 seeds)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = random(seed);
      const nodes = Array.from({ length: 3 + Math.floor(r() * 6) }, (_, i) =>
        node(`n${i}`, r() * 1000, r() * 1000, {
          radius: r() < 0.5 ? r() * 200 : undefined,
          bulge: r() < 0.2 ? r() * 2 - 1 : undefined,
          out: r() < 0.2 ? vec(r() * 200 - 100, r() * 200 - 100) : undefined,
        }),
      );
      const path = resolvePath({ nodes, closed: r() < 0.5 });
      expect(Number.isFinite(path.length)).toBe(true);
      let s = 0;
      for (const piece of path.pieces) {
        expect(piece.s0).toBeCloseTo(s, 6);
        expect(piece.s1).toBeGreaterThan(piece.s0);
        s = piece.s1;
      }
      // Consecutive pieces touch: rounding a corner never tears the line.
      for (let i = 1; i < path.pieces.length; i++) {
        expect(dist(segEnd(path.pieces[i - 1].seg), segStart(path.pieces[i].seg))).toBeLessThan(1e-6);
      }
    }
  });
});

describe('crossings', () => {
  it('finds one crossing between two lines, with its position on both', () => {
    const a = flattenPath(resolvePath(open(node('a', 0, 50), node('b', 100, 50))));
    const b = flattenPath(resolvePath(open(node('a', 30, 0), node('b', 30, 100))));
    const hits = crossings(a, b);
    expect(hits).toHaveLength(1);
    expect(hits[0].sA).toBeCloseTo(30, 9);
    expect(hits[0].sB).toBeCloseTo(50, 9);
  });

  it('finds the one crossing of a figure eight and ignores its closing joint', () => {
    const eight = loop(
      node('a', 0, 0), node('b', 400, 300, { bulge: -1 }), node('c', 400, 0), node('d', 0, 300, { bulge: 1 }),
    );
    expect(selfCrossings(flattenPath(resolvePath(eight)))).toHaveLength(1);
  });

  it('reports a crossing at a joint once', () => {
    const a = flattenPath(resolvePath(open(node('a', 0, 0), node('b', 50, 0), node('c', 100, 0))));
    const b = flattenPath(resolvePath(open(node('a', 50, -50), node('b', 50, 50))));
    expect(crossings(a, b)).toHaveLength(1);
  });

  it('does not invent crossings on a plain ring', () => {
    const ring = loop(node('a', 0, 0, { bulge: 1 }), node('b', 200, 0, { bulge: 1 }));
    expect(selfCrossings(flattenPath(resolvePath(ring)))).toHaveLength(0);
  });

  it('knows inside from outside', () => {
    const square = [vec(0, 0), vec(10, 0), vec(10, 10), vec(0, 10)];
    expect(insideOutline(square, vec(5, 5))).toBe(true);
    expect(insideOutline(square, vec(15, 5))).toBe(false);
  });
});
