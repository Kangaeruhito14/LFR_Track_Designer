/**
 * Validator tests.
 *
 * The first test is the regression that prompted the rewrite: on 2026-08-28 a
 * hand-drawn circuit with no start and no finish reported "✓ No issues found —
 * track looks good!". If that ever passes again, this fails.
 */
import { describe, expect, it } from 'vitest';
import { validateTrack } from './validator';
import { extractTrackModel } from './track-model';

const ARENA = { canvasWidth: 6000, canvasHeight: 6000, trackWidth: 20 };

/** A Fabric path object, positioned at the origin with no scaling. */
const pathObj = (d: any[], extra: Record<string, any> = {}) => ({
  type: 'path',
  left: 0,
  top: 0,
  scaleX: 1,
  scaleY: 1,
  path: d,
  ...extra,
});

const marker = (markerType: string) => ({
  type: 'rect',
  left: 100,
  top: 100,
  width: 40,
  height: 200,
  scaleX: 1,
  scaleY: 1,
  data: { type: 'marker', markerType },
});

describe('the 2026-08-28 regression', () => {
  it('does not call a hand-drawn track with no start or finish "good"', () => {
    // Exactly what the pen tool produces: an untagged path, nothing else.
    const canvas = { objects: [pathObj([['M', 0, 0], ['L', 1000, 0], ['L', 1000, 1000]])] };
    const r = validateTrack(canvas, ARENA);

    expect(r.stats.trackSegments).toBe(1);          // it was 0 — the root cause
    expect(r.errors.map((e) => e.code)).toContain('NO_START');
    expect(r.errors.map((e) => e.code)).toContain('NO_FINISH');
    expect(r.isValid).toBe(false);
  });
});

describe('recognising track geometry', () => {
  it('measures an untagged pen path in millimetres', () => {
    const r = validateTrack({ objects: [pathObj([['M', 0, 0], ['L', 1000, 0]])] }, ARENA);
    expect(r.stats.estimatedLength).toBeCloseTo(1000, 5);
    expect(r.stats.lengthLabel).toBe('1.00 m');
  });

  it('counts a prefab straight the same way', () => {
    const line = {
      type: 'line', left: 0, top: 0, x1: 0, y1: 0, x2: 500, y2: 0,
      scaleX: 1, scaleY: 1, data: { type: 'straight', length: 500 },
    };
    const r = validateTrack({ objects: [line] }, ARENA);
    expect(r.stats.trackSegments).toBe(1);
    expect(r.stats.estimatedLength).toBeCloseTo(500, 5);
  });

  it('reports an empty canvas', () => {
    const r = validateTrack({ objects: [] }, ARENA);
    expect(r.errors.map((e) => e.code)).toContain('EMPTY_CANVAS');
  });

  it('reports objects that contain no followable line', () => {
    const r = validateTrack({ objects: [{ type: 'i-text', left: 10, top: 10, text: 'hello' }] }, ARENA);
    expect(r.errors.map((e) => e.code)).toContain('NO_TRACK_GEOMETRY');
    expect(r.stats.totalObjects).toBe(1);
    expect(r.stats.trackSegments).toBe(0);
  });
});

describe('competition readiness', () => {
  it('passes once start and finish are present', () => {
    const canvas = {
      objects: [
        pathObj([['M', 0, 0], ['L', 2000, 0], ['L', 2000, 2000], ['L', 0, 2000], ['L', 0, 0]]),
        marker('start'),
        marker('finish'),
      ],
    };
    const r = validateTrack(canvas, ARENA);
    expect(r.errors).toHaveLength(0);
    expect(r.isValid).toBe(true);
    expect(r.stats.hasStart).toBe(true);
    expect(r.stats.hasFinish).toBe(true);
  });

  it('detects a closed loop', () => {
    const canvas = {
      objects: [
        pathObj([['M', 0, 0], ['L', 2000, 0], ['L', 2000, 2000], ['L', 0, 2000], ['L', 0, 0]]),
        marker('start'), marker('finish'),
      ],
    };
    expect(validateTrack(canvas, ARENA).stats.closedCircuit).toBe(true);
  });

  it('calls an open path open', () => {
    const canvas = {
      objects: [pathObj([['M', 0, 0], ['L', 2000, 0]]), marker('start'), marker('finish')],
    };
    const r = validateTrack(canvas, ARENA);
    expect(r.stats.closedCircuit).toBe(false);
    expect(r.info.map((i) => i.code)).toContain('OPEN_CIRCUIT');
  });
});

describe('geometry the robot has to survive', () => {
  it('warns when a corner is tighter than the guideline', () => {
    // A 30 mm-radius quarter turn, well under the 100 mm default.
    const pts: any[] = [['M', 0, 0]];
    for (let i = 1; i <= 24; i++) {
      const a = (i / 24) * (Math.PI / 2);
      pts.push(['L', 30 * Math.sin(a), 30 - 30 * Math.cos(a)]);
    }
    const r = validateTrack({ objects: [pathObj(pts)] }, ARENA);
    expect(r.warnings.map((w) => w.code)).toContain('TIGHT_RADIUS');
  });

  it('does not warn about a generous sweep', () => {
    const pts: any[] = [['M', 0, 0]];
    for (let i = 1; i <= 60; i++) {
      const a = (i / 60) * (Math.PI / 2);
      pts.push(['L', 600 * Math.sin(a), 600 - 600 * Math.cos(a)]);
    }
    const r = validateTrack({ objects: [pathObj(pts)] }, ARENA);
    expect(r.warnings.map((w) => w.code)).not.toContain('TIGHT_RADIUS');
  });

  it('flags geometry that leaves the arena', () => {
    const r = validateTrack({ objects: [pathObj([['M', 0, 0], ['L', 9000, 0]])] }, ARENA);
    expect(r.errors.map((e) => e.code)).toContain('OUT_OF_BOUNDS');
  });

  it('flags an undeclared self-crossing', () => {
    // A figure eight crosses itself once, with no junction or bridge declared.
    const r = validateTrack(
      { objects: [pathObj([['M', 0, 0], ['L', 1000, 1000], ['L', 1000, 0], ['L', 0, 1000], ['L', 0, 0]])] },
      ARENA,
    );
    expect(r.stats.crossings).toBeGreaterThan(0);
    expect(r.warnings.map((w) => w.code)).toContain('UNDECLARED_CROSSING');
  });
});

describe('the complexity score is transparent (§130)', () => {
  it('equals the sum of its published factors', () => {
    const canvas = {
      objects: [
        pathObj([['M', 0, 0], ['L', 2000, 0], ['L', 2000, 2000], ['L', 0, 2000], ['L', 0, 0]]),
        marker('start'), marker('finish'),
      ],
    };
    const r = validateTrack(canvas, ARENA);
    const summed = r.scoreBreakdown.reduce((s, f) => s + f.points, 0);
    expect(r.score).toBe(Math.min(summed, 100));
    expect(r.scoreBreakdown.every((f) => f.detail.length > 0)).toBe(true);
  });

  it('scores an empty canvas at zero, in the Beginner band', () => {
    const r = validateTrack({ objects: [] }, ARENA);
    expect(r.score).toBe(0);
    expect(r.band).toBe('Beginner');
  });

  it('rates a demanding track above a plain one', () => {
    const plain = validateTrack({ objects: [pathObj([['M', 0, 0], ['L', 2000, 0]])] }, ARENA);
    const hard = validateTrack(
      {
        objects: [
          pathObj([['M', 0, 0], ['L', 1000, 1000], ['L', 1000, 0], ['L', 0, 1000], ['L', 0, 0]]),
          { type: 'rect', left: 10, top: 10, width: 50, height: 50, data: { type: 'junction' } },
          { type: 'rect', left: 80, top: 10, width: 50, height: 50, data: { type: 'gap' } },
        ],
      },
      ARENA,
    );
    expect(hard.score).toBeGreaterThan(plain.score);
  });
});

describe('sustained curvature (the spiral case)', () => {
  it('rates a spiral above an oval of similar length', () => {
    // Found while generating the shipped templates: a 3.5-revolution spiral
    // closing to 136 mm scored 22 "Beginner" while a four-corner oval scored
    // 44, because countTurns sees the spiral as one sustained turn.
    const oval: any[] = [['M', 0, 500]];
    for (let i = 1; i <= 240; i++) {
      const a = (i / 240) * Math.PI * 2;
      oval.push(['L', Math.cos(a) * 900 + 1500, Math.sin(a) * 500 + 1500]);
    }
    const spiralPts: any[] = [['M', 1500, 1500]];
    for (let i = 1; i <= 600; i++) {
      const t = (i / 600) * 3.5;
      const a = t * Math.PI * 2;
      const r = 120 + 240 * t;
      spiralPts.push(['L', 1500 + Math.cos(a) * r, 1500 + Math.sin(a) * r]);
    }
    const mk = (d: any[]) => ({
      objects: [{ type: 'path', left: 0, top: 0, scaleX: 1, scaleY: 1, path: d }],
    });
    const o = validateTrack(mk(oval), ARENA);
    const sp = validateTrack(mk(spiralPts), ARENA);
    expect(sp.stats.turningDeg).toBeGreaterThan(o.stats.turningDeg * 2);
    expect(sp.score).toBeGreaterThan(o.score);
  });

  it('publishes the winding as a named score factor', () => {
    const spiralPts: any[] = [['M', 1500, 1500]];
    for (let i = 1; i <= 600; i++) {
      const t = (i / 600) * 3;
      const a = t * Math.PI * 2;
      const r = 150 + 220 * t;
      spiralPts.push(['L', 1500 + Math.cos(a) * r, 1500 + Math.sin(a) * r]);
    }
    const r = validateTrack(
      { objects: [{ type: 'path', left: 0, top: 0, scaleX: 1, scaleY: 1, path: spiralPts }] },
      ARENA,
    );
    const factor = r.scoreBreakdown.find((f) => f.label === 'Sustained curvature');
    expect(factor).toBeDefined();
    expect(factor!.points).toBeGreaterThan(0);
    expect(factor!.detail).toMatch(/revolutions/);
  });
});

describe('the model transforms Fabric coordinates', () => {
  it('honours left/top placement', () => {
    const m = extractTrackModel(
      { objects: [pathObj([['M', 0, 0], ['L', 100, 0]], { left: 500, top: 300 })] },
      { arenaWidthMm: 6000, arenaHeightMm: 6000, trackWidthMm: 20 },
    );
    expect(m.centrelines[0].points[0]).toEqual({ x: 500, y: 300 });
    expect(m.centrelines[0].points.at(-1)).toEqual({ x: 600, y: 300 });
  });

  it('honours scale', () => {
    const m = extractTrackModel(
      { objects: [pathObj([['M', 0, 0], ['L', 100, 0]], { scaleX: 3, scaleY: 1 })] },
      { arenaWidthMm: 6000, arenaHeightMm: 6000, trackWidthMm: 20 },
    );
    expect(m.totalLengthMm).toBeCloseTo(300, 5);
  });
});
