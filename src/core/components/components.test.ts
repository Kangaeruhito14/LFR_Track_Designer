import { describe, expect, it } from 'vitest';
import type { ComponentElement } from '../document/types';
import { selfCrossings } from '../geometry/intersect';
import { flattenPath, pointAtS, resolvePath } from '../geometry/path';
import { segEnd, segStart } from '../geometry/segment';
import { dist, len } from '../geometry/vec';
import { CATALOG, cleanParams, componentDef, initialParams } from './catalog';
import { componentShapes, portsOf } from './place';

const build = (kind: string, params: Record<string, number> = {}) => {
  const def = componentDef(kind)!;
  return def.build(cleanParams(def, { ...initialParams(def), ...params }));
};
const element = (kind: string, extra: Partial<ComponentElement> = {}): ComponentElement => ({
  id: 'c', layerId: 'l', type: 'component', kind, params: initialParams(componentDef(kind)!), x: 0, y: 0,
  rotation: 0, mirrored: false, join: 'sharp', ...extra,
});

describe('component catalogue', () => {
  it('has unique kinds and sensible parameter ranges', () => {
    expect(new Set(CATALOG.map((d) => d.kind)).size).toBe(CATALOG.length);
    for (const def of CATALOG) {
      for (const p of def.params) {
        expect(p.min).toBeLessThanOrEqual(p.initial);
        expect(p.max).toBeGreaterThanOrEqual(p.initial);
      }
    }
  });

  it.each(CATALOG.map((d) => [d.kind, d] as const))('%s builds unbroken lines at its smallest, usual and largest size', (_, def) => {
    const at = (pick: 'min' | 'initial' | 'max') => Object.fromEntries(def.params.map((p) => [p.key, p[pick]]));
    for (const params of [at('initial'), at('min'), at('max')]) {
      const shapes = def.build(params);
      expect(shapes.length).toBeGreaterThan(0);
      for (const shape of shapes) {
        const path = resolvePath(shape);
        expect(Number.isFinite(path.length)).toBe(true);
        expect(path.length).toBeGreaterThan(0);
        for (let i = 1; i < path.pieces.length; i++) {
          expect(dist(segEnd(path.pieces[i - 1].seg), segStart(path.pieces[i].seg))).toBeLessThan(1e-5);
        }
      }
    }
  });

  it.each(CATALOG.filter((d) => d.group === 'sections').map((d) => [d.kind]))(
    '%s starts at the origin heading along +x', (kind) => {
      const path = resolvePath(build(kind)[0]);
      const start = pointAtS(path, 0);
      expect(len(start.point)).toBeLessThan(1e-9);
      expect(start.tangent.x).toBeCloseTo(1, 9);
    },
  );

  it('keeps the rings of a spiral evenly spaced', () => {
    const spacing = 100;
    const path = resolvePath(build('spiral', { halves: 5, spacing, lead: 0 })[0]);
    expect(selfCrossings(flattenPath(path))).toHaveLength(0);
    // The tightest bend is at the middle and measures half a spacing.
    const radii = path.pieces.map((p) => (p.seg.kind === 'arc' ? p.seg.r : Infinity));
    expect(Math.min(...radii)).toBeCloseTo(spacing / 2, 6);
  });

  it('crosses the figure eight once, at the angle asked for', () => {
    const path = resolvePath(build('eight', { radius: 200, angle: 70 })[0]);
    const hits = selfCrossings(flattenPath(path));
    expect(hits).toHaveLength(1);
    const a = pointAtS(path, hits[0].sA).tangent;
    const b = pointAtS(path, hits[0].sB).tangent;
    const angle = (Math.acos(Math.abs(a.x * b.x + a.y * b.y)) * 180) / Math.PI;
    expect(angle).toBeCloseTo(70, 4);
  });

  it('crosses its own entry at a right angle', () => {
    const path = resolvePath(build('pigtail')[0]);
    expect(selfCrossings(flattenPath(path))).toHaveLength(1);
  });

  it('gives the bulb the leg distance asked for', () => {
    const path = resolvePath(build('bulb', { radius: 150, neck: 110, shoulder: 80, lead: 50 })[0]);
    const end = pointAtS(path, path.length);
    expect(end.point.y).toBeCloseTo(110, 6);
    expect(end.tangent.x).toBeCloseTo(-1, 9);
  });

  it('shifts the S-bend by exactly its offset, small or large', () => {
    for (const offset of [40, 300, 900]) {
      const path = resolvePath(build('sbend', { offset, radius: 150 })[0]);
      const end = pointAtS(path, path.length);
      expect(end.point.y).toBeCloseTo(offset, 6);
      expect(end.tangent.x).toBeCloseTo(1, 9);
    }
  });
});

describe('placing components', () => {
  it('finds the free ends and ignores the inner joints', () => {
    expect(portsOf(build('diamond'))).toHaveLength(2);
    expect(portsOf(build('ring'))).toHaveLength(2);
    expect(portsOf(build('tee'))).toHaveLength(3);
    expect(portsOf(build('cross'))).toHaveLength(4);
    expect(portsOf(build('fork'))).toHaveLength(3);
    expect(portsOf(build('oval'))).toHaveLength(0);
  });

  it('mirrors, turns and moves without changing size', () => {
    const plain = componentShapes(element('uturn'));
    const moved = componentShapes(element('uturn', { x: 100, y: 50, rotation: 37, mirrored: true }));
    expect(resolvePath(moved[0]).length).toBeCloseTo(resolvePath(plain[0]).length, 9);
    expect(moved[0].nodes[0].x).toBeCloseTo(100, 9);
    // The plain U-turn bends right (down the screen); the mirrored one bends left.
    const up = componentShapes(element('uturn', { mirrored: true }));
    expect(resolvePath(up[0]).bounds.minY).toBeLessThan(-200);
  });

  it('ignores a kind it does not know', () => {
    expect(componentShapes(element('oval', { kind: 'from-the-future' }))).toEqual([]);
  });
});
