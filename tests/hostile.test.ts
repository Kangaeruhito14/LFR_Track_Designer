/**
 * Documents made to cause trouble. They reach us as files and as shared links, so opening one must
 * never crash the program, freeze it, or make it claim something it did not check.
 */
import { describe, expect, it, vi } from 'vitest';
import { findBends } from '../src/core/analysis/bends';
import { closeApproaches } from '../src/core/analysis/clearance';
import { estimateSpeed } from '../src/core/analysis/course';
import { outlinesOf } from '../src/core/export/outline';
import { trackPaths } from '../src/core/document/paths';
import { LIMITS, parseDocument, writeDocument } from '../src/core/document/parse';
import type { TrackDocument } from '../src/core/document/types';
import { checkTrack } from '../src/core/rules/report';
import { buildScene } from '../src/core/scene/build';
import { MAX_CROSSINGS, findContacts } from '../src/core/topology/contacts';
import { board, line, withElements } from './support/build';

type Raw = Record<string, any>;
const raw = (): Raw => JSON.parse(writeDocument(board(3000, 2000)));
const path = (id: string, nodes: Raw[], closed = false): Raw =>
  ({ id, type: 'path', layerId: 'track', cap: 'flat', join: 'sharp', shape: { closed, nodes: nodes.map((n, i) => ({ id: `n${i}`, ...n })) } });

function open(input: Raw): { doc: TrackDocument; warnings: readonly string[] } {
  const result = parseDocument(JSON.parse(JSON.stringify(input)));
  if (!result.ok) throw new Error(result.error);
  return result;
}
// Each test sets its own limit with `within`. The runner's limit must not be the shorter one.
vi.setConfig({ testTimeout: 30_000 });

const within = (ms: number, work: () => void): void => {
  const start = performance.now();
  work();
  expect(performance.now() - start).toBeLessThan(ms);
};
const everything = (doc: TrackDocument) => {
  const report = checkTrack(doc);
  findBends(doc);
  estimateSpeed(doc);
  return report;
};

describe('names that every object already has', () => {
  it('are not mistaken for checks', () => {
    const input = raw();
    input.elements = [path('a', [{ x: 100, y: 100 }, { x: 900, y: 100 }])];
    const items = ['toString', 'constructor', 'hasOwnProperty', '__proto__', 'valueOf'].map((check) =>
      ({ check, status: 'limit', limit: { min: 1 }, severity: 'error', text: 'A rule' }));
    input.rules = { profileId: 'x', custom: { id: 'x', name: 'X', items } };
    expect(checkTrack(open(input).doc).rules.map((r) => r.outcome)).toEqual(items.map(() => 'manual'));
  });

  it('are not accepted as ids', () => {
    const text = writeDocument(board()).replace('"assets": {}', '"assets": {"__proto__": {"mime": "image/png", "data": "AAAA", "widthPx": 1, "heightPx": 1}}');
    const result = parseDocument(JSON.parse(text));
    expect(result.ok && Object.getPrototypeOf(result.doc.assets)).toBe(Object.prototype);
    expect(result.ok && result.warnings).toHaveLength(1);
  });

  it('do not turn a component into something else', () => {
    for (const kind of ['constructor', '__proto__', 'toString']) {
      const input = raw();
      input.elements = [{ id: 'c', type: 'component', layerId: 'track', kind, params: { constructor: 1 }, x: 0, y: 0, rotation: 0, mirrored: false, join: 'sharp' }];
      expect(trackPaths(open(input).doc)).toEqual([]);
    }
  });
});

describe('small files that describe enormous tracks', () => {
  it('are cut down to a length that can be checked', () => {
    const input = raw();
    input.board = { widthMm: 50000, heightMm: 50000 };
    input.elements = Array.from({ length: 40 }, (_, k) =>
      path(`e${k}`, Array.from({ length: 1000 }, (_, i) => ({ x: i % 2 ? 50000 : 0, y: i * 40 + k }))));
    within(3000, () => {
      const { doc, warnings } = open(input);
      expect(trackPaths(doc).reduce((sum, p) => sum + p.path.length, 0)).toBeLessThanOrEqual(LIMITS.lengthInTotalMm);
      expect(warnings.join()).toContain('too long');
    });
  });

  it('are cut down to curves that can be drawn', () => {
    const input = raw();
    input.elements = Array.from({ length: 12 }, (_, k) =>
      path(`e${k}`, Array.from({ length: 5000 }, (_, i) => ({ x: 10 + (i % 1000) * 2, y: 10 + Math.floor(i / 1000) * 5 + k * 100, bulge: 5 }))));
    within(4000, () => {
      const { doc } = open(input);
      expect(trackPaths(doc).reduce((sum, p) => sum + p.poly.points.length, 0)).toBeLessThanOrEqual(LIMITS.curvePoints);
    });
  });

  it('are still checked in reasonable time at the limit', () => {
    // 1.6 km of line, back and forth across the board, 1.25 mm apart.
    const input = raw();
    input.elements = [path('a', Array.from({ length: 1200 }, (_, i) => ({ x: Math.floor(i / 2) % 2 === (i % 2) ? 100 : 1400, y: 100 + Math.floor(i / 2) * 2.5 })))];
    const { doc } = open(input);
    within(8000, () => everything(doc));
  });
});

describe('scribbles', () => {
  it('stop at a number of crossings, and say so', () => {
    const lines = Array.from({ length: 100 }, (_, i) => [
      line(`h${i}`, [[100, 100 + i * 15], [1900, 100 + i * 15]]), line(`v${i}`, [[110 + i * 15, 90], [110 + i * 15, 1700]]),
    ]).flat();
    const doc = withElements(board(3000, 2000), ...lines);
    within(8000, () => {
      const report = everything(doc);
      expect(findContacts(doc).complete).toBe(false);
      expect(findContacts(doc).contacts.length).toBeLessThanOrEqual(MAX_CROSSINGS + 200);
      expect(report.drawing.map((f) => f.check)).toContain('too-many');
      expect(report.status).toBe('problems');
    });
  });

  it('of thousands of short lines are read quickly', () => {
    const doc = withElements(board(3000, 2000), ...Array.from({ length: 4000 }, (_, i) =>
      line(`e${i}`, [[(i % 80) * 36 + 10, Math.floor(i / 80) * 38 + 10], [(i % 80) * 36 + 34, Math.floor(i / 80) * 38 + 14]])));
    within(8000, () => everything(doc));
  });

  it('are not turned into outlines when that would take too long', () => {
    const scribble = (points: number) => buildScene(withElements(board(5000, 5000), line('a', Array.from({ length: points }, (_, i) =>
      [2500 + 2000 * Math.sin(i * 1.7), 2500 + 2000 * Math.cos(i * 2.3)] as const))), { print: true });
    expect(outlinesOf(scribble(60))).toHaveLength(1);
    within(8000, () => expect(outlinesOf(scribble(4000))).toBeNull());
  });
});

describe('rules nobody could follow', () => {
  it('are handed to a person instead of being passed', () => {
    const input = raw();
    input.elements = [path('a', [{ x: 100, y: 100 }, { x: 900, y: 100 }])];
    input.rules = { profileId: 'x', custom: { id: 'x', name: 'X', items: [{ check: 'line-spacing', status: 'limit', limit: { min: 90000 }, severity: 'error', text: 'Far apart' }] } };
    const [result] = checkTrack(open(input).doc).rules;
    expect(result.outcome).toBe('manual');
    expect(result.measured).toContain('not measured');
  });

  it('cannot repeat one check to make it slow', () => {
    const input = raw();
    input.rules = { profileId: 'x', custom: { id: 'x', name: 'X', items: Array.from({ length: 200 }, () => ({ check: 'free-space', status: 'limit', limit: { min: 400 }, severity: 'error', text: 'Again' })) } };
    expect(open(input).doc.rules.custom!.items).toHaveLength(1);
  });

  it('do not widen the search for neighbours without end', () => {
    const doc = withElements(board(3000, 2000), ...Array.from({ length: 20 }, (_, i) => line(`e${i}`, [[100, 90 * i + 50], [2900, 90 * i + 50]])));
    within(4000, () => closeApproaches(doc, 1e9));
  });
});
