import { describe, expect, it } from 'vitest';
import { board, component, gap, line, marker, withElements } from '../../../tests/support/build';
import * as B from '../geometry/bounds';
import { boundsOf } from './bounds';
import { addElements, elementById, pasteFragment, withGroups } from './edit';
import { parseDocument, writeDocument } from './parse';
import { makePart } from './part';
import type { PathElement, TrackDocument, TrackElement } from './types';

const ids = (doc: TrackDocument): Set<string> => new Set(doc.elements.map((e) => e.id));
/** A line with a gap and a start on it, and a circle beside it. */
const course = (): TrackDocument => {
  const doc = withElements(board(), line('a', [[500, 300], [1300, 300]]), component('c', 'circle', 2000, 900));
  return addElements(doc, [gap(doc, 'g', 'a', 400), marker(doc, 's', 'start', 'a', 0)]);
};

describe('a part of my own', () => {
  it('takes along what sits on its lines, and lies around the origin', () => {
    const { part, left } = makePart(course(), new Set(['a']), 'Gap test')!;
    expect(part.elements.map((e) => e.id)).toEqual(['a', 'g', 's']);
    expect([part.title, left]).toEqual(['Gap test', 0]);
    const middle = B.center(boundsOf(part, ids(part)));
    expect(Math.hypot(middle.x, middle.y)).toBeLessThan(1);
    // Whole millimetres stay whole, or nothing would meet the grid of the next track.
    const { nodes } = (part.elements[0] as PathElement).shape;
    expect(nodes.every((n) => Number.isInteger(n.x) && Number.isInteger(n.y))).toBe(true);
    expect(nodes[1].x - nodes[0].x).toBe(800);
  });

  it('is a track that can be stored and read like any other', () => {
    const { part } = makePart(course(), new Set(['a', 'c']), 'Both')!;
    const read = parseDocument(JSON.parse(writeDocument(part)));
    expect(read.ok && read.warnings).toEqual([]);
    expect(read.ok && read.doc).toEqual(part);
  });

  it('leaves out what sits on a line that was not selected, and says how much', () => {
    const { part, left } = makePart(course(), new Set(['c', 'g', 's']), '')!;
    expect(part.elements.map((e) => e.id)).toEqual(['c']);
    expect(left).toBe(2);
    expect(makePart(course(), new Set(['g', 's']), '')).toBeNull();
    expect(makePart(course(), new Set(), '')).toBeNull();
  });

  it('is one piece when it is put on another track, can be moved there, and leaves the track it came from alone', () => {
    const from = course();
    const locked = { ...from, elements: from.elements.map((e): TrackElement => (e.id === 'c' ? { ...e, locked: true } : e)) };
    const { part } = makePart(locked, new Set(['a', 'c']), 'Both')!;
    expect(part.elements.some((e) => e.locked)).toBe(false);
    const { doc, ids: added } = pasteFragment(board(), part);
    const first = doc.elements.find((e) => added.has(e.id))!;
    expect(withGroups(doc, [first.id]).size).toBe(2);
    expect(elementById(locked, 'c')).toMatchObject({ x: 2000, y: 900, locked: true });
  });

  it('holds only what can be seen, and only the pictures it shows', () => {
    const doc = course();
    const hidden = { ...doc, elements: doc.elements.map((e): TrackElement => (e.id === 'a' ? { ...e, hidden: true } : e)) };
    expect(makePart(hidden, new Set(['a', 'c']), '')!.part.elements.map((e) => e.id)).toEqual(['c']);
    const asset = { id: 'i1', name: 'Logo', mime: 'image/png' as const, data: 'AAAA', widthPx: 1, heightPx: 1 };
    const image = { id: 'i', type: 'image' as const, layerId: 'markings', assetId: 'i1', x: 100, y: 100, widthMm: 50, heightMm: 50, rotation: 0, opacity: 1 };
    const withLogo = { ...addElements(doc, [image]), assets: { i1: asset, i2: { ...asset, id: 'i2' } } };
    expect(Object.keys(makePart(withLogo, new Set(['i']), '')!.part.assets)).toEqual(['i1']);
    expect(Object.keys(makePart(withLogo, new Set(['c']), '')!.part.assets)).toEqual([]);
  });
});
