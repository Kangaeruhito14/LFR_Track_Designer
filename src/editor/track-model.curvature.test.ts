/**
 * How accurately does the model report "sharpest turn"?
 *
 * This number is a design decision input — a competitor reads it and decides
 * whether their robot can hold the line. An answer that is 27% pessimistic is
 * not obviously better than no answer, so the pipeline is characterised here
 * against arcs whose true radius is known by construction.
 */
import { describe, expect, it } from 'vitest';
import { minTurnRadius, type Pt } from '../lib/geometry';

/** A perfect quarter arc, sampled every `stepDeg` degrees. */
function arc(radius: number, stepDeg = 5, sweepDeg = 90): Pt[] {
  const pts: Pt[] = [];
  for (let a = 0; a <= sweepDeg; a += stepDeg) {
    const r = (a * Math.PI) / 180;
    pts.push({ x: radius * Math.sin(r), y: radius - radius * Math.cos(r) });
  }
  return pts;
}

const measured = (pts: Pt[]) => minTurnRadius(pts).radiusMm;

describe('sharpest-turn accuracy', () => {
  for (const r of [50, 90, 150, 300]) {
    it(`reports a ${r} mm arc within 15%`, () => {
      const got = measured(arc(r));
      expect(Math.abs(got - r) / r).toBeLessThan(0.15);
    });
  }

  it('survives coarse input (a 90 mm arc drawn in 14 steps)', () => {
    const got = measured(arc(90, 90 / 14));
    expect(Math.abs(got - 90) / 90).toBeLessThan(0.15);
  });

  it('still reports a straight line as straight', () => {
    const line: Pt[] = [];
    for (let x = 0; x <= 1000; x += 10) line.push({ x, y: 0 });
    expect(measured(line)).toBe(Infinity);
  });

  it('does not flatten a genuine hairpin into a gentle curve', () => {
    // A 40 mm U-turn must still read as tight, not be smoothed away.
    const pts: Pt[] = [];
    for (let a = 0; a <= 180; a += 5) {
      const r = (a * Math.PI) / 180;
      pts.push({ x: 40 * Math.sin(r), y: 40 - 40 * Math.cos(r) });
    }
    expect(measured(pts)).toBeLessThan(60);
  });
});
