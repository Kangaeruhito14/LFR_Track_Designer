import { describe, expect, it } from 'vitest';
import { findRoute } from '@/core/topology/route';
import { findTemplate } from '@/templates';
import { namesOf } from './route';

const names = (nodes: readonly number[]): string[] => namesOf(nodes.map((node) => ({ node }))).map((n) => `${n.junction} ${n.again}`.trim());

describe('names of junctions', () => {
  it('counts places, and says when the robot comes back to one', () => {
    expect(names([])).toEqual([]);
    expect(names([7, 3, 3, 7])).toEqual(['Junction 1', 'Junction 2', 'Junction 2 second time', 'Junction 1 second time']);
    expect(names([4, 4, 4, 4, 4])).toEqual(['Junction 1', 'Junction 1 second time', 'Junction 1 third time', 'Junction 1 fourth time', 'Junction 1 5th time']);
  });

  it('gives a track as many junctions as it has', () => {
    const { decisions } = findRoute(findTemplate('valley-run')!.build());
    expect(decisions).toHaveLength(6);
    expect(new Set(namesOf(decisions).map((n) => n.junction)).size).toBe(3);
  });
});
