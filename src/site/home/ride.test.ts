import { describe, expect, it } from 'vitest';
import { makeNode, resolvePath } from '@/core/geometry/path';
import { heights, isParked, ride, startRide } from './ride';

const node = (i: number, x: number, y: number, radius?: number) => makeNode({ id: `n${i}`, x, y, radius });
/** Down, a U-turn, up again, another one, and down to the end. */
const line = resolvePath({
  closed: false,
  nodes: [node(0, 100, 0), node(1, 100, 1000, 100), node(2, 300, 1000, 100), node(3, 300, 200, 100), node(4, 500, 200, 100), node(5, 500, 3000)],
});
const AHEAD = 80;
const DT = 1 / 60;

function drive(from: number, goal: number, seconds: number) {
  let r = startRide(line, from, AHEAD);
  const seen = [r];
  for (let t = 0; t < seconds; t += DT) seen.push((r = ride(line, r, goal, DT, AHEAD)));
  return seen;
}

describe('the robot on the home page', () => {
  it('arrives, stops and stays there', () => {
    const seen = drive(0, 1500, 6);
    const last = seen[seen.length - 1];
    expect(last.s).toBe(1500);
    expect(last.speed).toBe(0);
    expect(isParked(last, line, 1500, AHEAD)).toBe(true);
  });

  it('never leaves the line and never jumps', () => {
    const seen = drive(0, line.length, 6);
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i].s).toBeGreaterThanOrEqual(seen[i - 1].s);
      expect(seen[i].s).toBeLessThanOrEqual(line.length);
      expect(seen[i].s - seen[i - 1].s).toBeLessThan(line.length / 10);
    }
  });

  it('arrives in a few seconds, however far it has to go', () => {
    const long = resolvePath({ closed: false, nodes: [node(0, 0, 0), node(1, 0, 40000)] });
    let r = startRide(long, 0, AHEAD);
    let t = 0;
    while (r.s < long.length && t < 20) {
      r = ride(long, r, long.length, DT, AHEAD);
      t += DT;
    }
    expect(t).toBeLessThan(6);
  });

  it('turns round to drive back, and faces forward again when it stands', () => {
    const back = drive(2500, 1700, 1);
    const moving = back.find((r) => r.speed < -500)!;
    // There the line points down, so on the way back the robot looks up.
    expect(back.some((r) => Math.sin(r.angle) < -0.9 && r.speed < 0)).toBe(true);
    expect(moving.s).toBeLessThan(2500);
    const parked = drive(2500, 1700, 6).pop()!;
    expect(isParked(parked, line, 1700, AHEAD)).toBe(true);
  });

  it('knows how far it has to be for a height on the page', () => {
    const at = heights(line);
    expect(at(0)).toBe(0);
    expect(at(500)).toBeCloseTo(500, -2);
    // At 1000 the line turns up again. Everything below that is on the last part.
    expect(at(1001)).toBeGreaterThan(2400);
    expect(at(99999)).toBe(line.length);
  });

  it('survives a long pause between two pictures', () => {
    const r = ride(line, startRide(line, 0, AHEAD), 1500, 5, AHEAD);
    expect(r.s).toBeLessThanOrEqual(1500);
    expect(Number.isFinite(r.angle)).toBe(true);
  });
});
