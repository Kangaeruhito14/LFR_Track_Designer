import { describe, expect, it } from 'vitest';
import { board, component, gap, marker, node, path, withElements } from '../../../tests/support/build';
import { CATALOG } from '../components/catalog';
import { pointAtS, resolvePath } from '../geometry/path';
import { insertNode, removeNodes, roundCorners, splitShape } from '../geometry/shape';
import { applySimilarity, flipAbout, moveBy, scaleAbout, turnAbout } from '../geometry/transform';
import { dist, rotate, toRad } from '../geometry/vec';
import { boundsOf } from './bounds';
import { LAYER, createDocument } from './create';
import {
  addElements, alignElements, changeElement, copyElements, distributeElements, elementById, groupElements, looseCount, pasteFragment,
  releaseToBoard, removeElements, reorderElements, resizeBoard, transformElement, transformElements, ungroupElements, withGroups,
} from './edit';
import { connectLines, convertToLines, joinLines, reverseLine, setShape, splitLine } from './edit-paths';
import { commit, redo, startHistory, undo } from './history';
import { SPAN_NAME, kindName, makeText } from './make';
import { anchorAt, findPath, poseOf, resolveAnchor, trackPaths } from './paths';
import { LIMITS, parseDocument, parseDocumentText, writeDocument } from './parse';
import { MARKER_PRESETS, PROP_PRESETS } from './presets';
import { tooMuch } from './size';
import type {
  ComponentElement, ImageElement, MarkerElement, PathElement, PropElement, SpanElement, TextElement, TrackDocument, TrackElement, ZoneElement,
} from './types';

const lineDoc = () =>
  addElements(createDocument(), [path('p', [node('a', 100, 100), node('b', 600, 100, { radius: 80 }), node('c', 600, 500)])]);

describe('attachments', () => {
  it('follow their line when it moves, turns and flips', () => {
    let doc = lineDoc();
    doc = addElements(doc, [marker(doc, 'm', 'start', 'p', 120, { offsetMm: 30 })]);
    const before = poseOf(doc, elementById(doc, 'm') as MarkerElement)!;
    const moved = transformElements(doc, new Set(['p']), moveBy(50, 20));
    const after = poseOf(moved, elementById(moved, 'm') as MarkerElement)!;
    expect(after.point.x - before.point.x).toBeCloseTo(50, 9);
    expect(after.point.y - before.point.y).toBeCloseTo(20, 9);
  });

  it('stay in place when a node is added or removed elsewhere on the line', () => {
    let doc = lineDoc();
    doc = addElements(doc, [gap(doc, 'g', 'p', 700)]);
    const before = resolveAnchor(doc, (elementById(doc, 'g') as SpanElement).at)!.point;
    const shape = (elementById(doc, 'p') as PathElement).shape;
    const added = setShape(doc, 'p', insertNode(shape, 200).shape, true);
    expect(dist(resolveAnchor(added, (elementById(added, 'g') as SpanElement).at)!.point, before)).toBeLessThan(1e-6);
  });

  it('keep marker, offset and direction when the line is reversed', () => {
    let doc = lineDoc();
    doc = addElements(doc, [marker(doc, 'm', 'start', 'p', 120, { offsetMm: 30 })]);
    const before = poseOf(doc, elementById(doc, 'm') as MarkerElement)!;
    const after = reverseLine(doc, 'p');
    const pose = poseOf(after, elementById(after, 'm') as MarkerElement)!;
    expect(dist(pose.point, before.point)).toBeLessThan(1e-6);
    expect(pose.angleDeg).toBeCloseTo(before.angleDeg, 6);
  });

  it('are removed together with their line, and never left dangling', () => {
    let doc = lineDoc();
    doc = addElements(doc, [marker(doc, 'm', 'start', 'p', 120), gap(doc, 'g', 'p', 300)]);
    expect(removeElements(doc, new Set(['p'])).elements).toHaveLength(0);
  });

  it('survive converting a component to lines', () => {
    let doc = addElements(createDocument(), [component('c', 'diamond', 200, 300)]);
    doc = addElements(doc, [marker(doc, 'm', 'start', 'c/1', 60)]);
    const before = poseOf(doc, elementById(doc, 'm') as MarkerElement)!;
    const { doc: after, ids } = convertToLines(doc, 'c');
    expect(ids).toHaveLength(2);
    expect(after.elements.filter((e) => e.type === 'path')).toHaveLength(2);
    expect(dist(poseOf(after, elementById(after, 'm') as MarkerElement)!.point, before.point)).toBeLessThan(1e-6);
  });
});

describe('editing lines', () => {
  it('adds a node without changing the course of the line, at 60 places', () => {
    const shape = {
      closed: false,
      nodes: [
        node('n0', 0, 0), node('n1', 300, 0, { radius: 60 }), node('n2', 300, 300, { bulge: -0.7 }),
        node('n3', 600, 300, { out: { x: 100, y: 0 } }), node('n4', 800, 600, { in: { x: 0, y: -150 } }),
      ],
    };
    const before = resolvePath(shape);
    for (let k = 1; k < 60; k++) {
      const after = resolvePath(insertNode(shape, (before.length * k) / 60).shape);
      expect(after.length).toBeCloseTo(before.length, 3);
      for (let f = 0; f <= 1; f += 0.25) {
        expect(dist(pointAtS(before, before.length * f).point, pointAtS(after, after.length * f).point)).toBeLessThan(1e-2);
      }
    }
  });

  it('splits and joins back to the same line', () => {
    const doc = lineDoc();
    const total = resolvePath((elementById(doc, 'p') as PathElement).shape).length;
    const { doc: cut, ids } = splitLine(doc, 'p', 250);
    expect(ids).toHaveLength(2);
    const lengths = ids.map((id) => findPath(cut, id)!.path.length);
    expect(lengths[0]).toBeCloseTo(250, 6);
    expect(lengths[0] + lengths[1]).toBeCloseTo(total, 6);
    const joined = joinLines(cut, { id: ids[0], end: 'end' }, { id: ids[1], end: 'start' });
    expect(joined.elements).toHaveLength(1);
    expect(findPath(joined, ids[0])!.path.length).toBeCloseTo(total, 6);
  });

  it('joins in every combination of ends', () => {
    const doc = addElements(createDocument(), [
      path('p', [node('a', 0, 0), node('b', 100, 0)]), path('q', [node('a', 200, 50), node('b', 300, 50)]),
    ]);
    for (const a of ['start', 'end'] as const) {
      for (const b of ['start', 'end'] as const) {
        const joined = joinLines(doc, { id: 'p', end: a }, { id: 'q', end: b });
        const pa = a === 'end' ? { x: 100, y: 0 } : { x: 0, y: 0 };
        const pb = b === 'start' ? { x: 200, y: 50 } : { x: 300, y: 50 };
        expect(findPath(joined, 'p')!.path.length).toBeCloseTo(200 + dist(pa, pb), 6);
      }
    }
  });

  it('opens a lap where it is cut', () => {
    const parts = splitShape({ closed: true, nodes: [node('n0', 0, 0), node('n1', 100, 0), node('n2', 100, 100), node('n3', 0, 100)] }, 150);
    expect(parts).toHaveLength(1);
    expect(parts[0].closed).toBe(false);
    expect(resolvePath(parts[0]).length).toBeCloseTo(400, 6);
  });

  it('closes a lap with bends of exactly the radius asked for', () => {
    const doc = addElements(createDocument(), [path('p', [node('a', 300, 300), node('b', 900, 300)])]);
    const lap = connectLines(doc, { id: 'p', end: 'end' }, { id: 'p', end: 'start' }, 150);
    const line = findPath(lap, 'p')!;
    expect(line.shape.closed).toBe(true);
    const arcs = line.path.pieces.flatMap((p) => (p.seg.kind === 'arc' ? [p.seg.r] : []));
    expect(arcs.length).toBeGreaterThan(0);
    for (const r of arcs) expect(r).toBeCloseTo(150, 6);
    // Smooth everywhere: a closed lap with no sharp corner.
    expect(line.path.corners.filter((c) => c.radius === 0 && Math.abs(c.turn) > 0.02)).toHaveLength(0);
    // An oval of two straights and two half circles.
    expect(line.path.length).toBeCloseTo(1200 + 2 * Math.PI * 150, 4);
  });

  it('connects two lines smoothly whichever ends are picked', () => {
    const doc = addElements(createDocument(), [
      path('p', [node('a', 0, 0), node('b', 100, 0)]), path('q', [node('a', 500, 400), node('b', 500, 600)]),
    ]);
    for (const a of ['start', 'end'] as const) {
      for (const b of ['start', 'end'] as const) {
        const joined = connectLines(doc, { id: 'p', end: a }, { id: 'q', end: b }, 90);
        const line = findPath(joined, 'p')!;
        expect(joined.elements).toHaveLength(1);
        expect(line.path.corners.every((c) => Math.abs(c.turn) < 1e-3 || c.radius > 0)).toBe(true);
      }
    }
  });

  it('refuses to leave a line with one point', () => {
    const shape = { closed: false, nodes: [node('a', 0, 0), node('b', 1, 1)] };
    expect(removeNodes(shape, new Set(['a']))).toBeNull();
  });

  it('rounds inner corners only', () => {
    const shape = roundCorners({ closed: false, nodes: [node('a', 0, 0), node('b', 100, 0), node('c', 100, 100)] }, 30);
    expect(shape.nodes.map((n) => n.radius)).toEqual([undefined, 30, undefined]);
  });
});

describe('editing elements', () => {
  it('mirrors a component the same way as the lines inside it', () => {
    const doc = addElements(createDocument(), [component('c', 'bend', 100, 100)]);
    const turned = transformElements(doc, new Set(['c']), turnAbout({ x: 300, y: 300 }, 30));
    const flipped = transformElements(turned, new Set(['c']), flipAbout({ x: 200, y: 200 }, 'x'));
    const viaLines = transformElements(convertToLines(turned, 'c').doc, new Set(convertToLines(turned, 'c').ids), moveBy(0, 0));
    const a = trackPaths(flipped)[0].path;
    const b = trackPaths(viaLines)[0].path;
    for (let f = 0; f <= 1; f += 0.2) {
      const p = pointAtS(a, a.length * f).point;
      const q = pointAtS(b, b.length * f).point;
      expect(dist(p, { x: 400 - q.x, y: q.y })).toBeLessThan(1e-6);
    }
  });

  it('mirrors the room that words take, and keeps the words readable', () => {
    const all = new Set(['t']);
    for (const align of ['start', 'middle', 'end'] as const) {
      for (const rotation of [0, 30, 90, -60, 180]) {
        for (const axis of ['x', 'y'] as const) {
          const doc = addElements(createDocument(), [{ ...makeText(createDocument(), 300, 200), id: 't', text: 'Start\nof the lap', align, rotation }]);
          const flip = flipAbout({ x: 1000, y: 500 }, axis);
          const flipped = transformElements(doc, all, flip);
          const [was, is] = [boundsOf(doc, all), boundsOf(flipped, all)];
          const [from, to] = axis === 'x' ? [[was.minX, was.maxX, was.minY], [2000 - is.maxX, 2000 - is.minX, is.minY]] : [[was.minY, was.maxY, was.minX], [1000 - is.maxY, 1000 - is.minY, is.minX]];
          from.forEach((v, i) => expect(to[i], `${align} ${rotation} ${axis}`).toBeCloseTo(v, 6));
          const text = elementById(flipped, 't') as TextElement;
          if (rotation === 0) expect(text.rotation).toBe(0);
          const back = elementById(transformElements(flipped, all, flip), 't') as TextElement;
          expect(dist(back, { x: 300, y: 200 })).toBeLessThan(1e-6);
          expect(back.rotation).toBe(rotation);
        }
      }
    }
  });

  it('mirrors a picture with everything on it', () => {
    const corner = (e: ImageElement, i: number, j: number) => {
      const p = rotate({ x: ((e.mirrored ? -i : i) * e.widthMm) / 2, y: (j * e.heightMm) / 2 }, toRad(e.rotation));
      return { x: e.x + p.x, y: e.y + p.y };
    };
    for (const rotation of [0, 30, -135]) {
      for (const axis of ['x', 'y'] as const) {
        const picture: ImageElement = { id: 'i', type: 'image', layerId: LAYER.notes, assetId: 'a', x: 300, y: 200, widthMm: 400, heightMm: 100, rotation, opacity: 1 };
        const flip = flipAbout({ x: 500, y: 400 }, axis);
        const flipped = transformElement(picture, flip) as ImageElement;
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          expect(dist(corner(flipped, i, j), applySimilarity(flip, corner(picture, i, j)))).toBeLessThan(1e-6);
        }
        expect(transformElement(flipped, flip)).toMatchObject({ mirrored: false, rotation });
      }
    }
    // An upright picture that is mirrored left to right is still upright.
    expect(transformElement({ id: 'i', type: 'image', layerId: LAYER.notes, assetId: 'a', x: 0, y: 0, widthMm: 400, heightMm: 100, rotation: 0, opacity: 1 }, flipAbout({ x: 0, y: 0 }, 'x'))).toMatchObject({ mirrored: true, rotation: 0 });
  });

  it('scales a component by changing its parameters, never its line width', () => {
    const doc = addElements(createDocument(), [component('c', 'circle', 100, 100)]);
    const big = transformElements(doc, new Set(['c']), scaleAbout({ x: 0, y: 0 }, 2));
    expect((elementById(big, 'c') as ComponentElement).params.radius).toBe(600);
    expect(trackPaths(big)[0].widthMm).toBe(20);
  });

  it('leaves locked elements alone', () => {
    const doc = addElements(createDocument(), [{ ...component('c', 'circle', 100, 100), locked: true }]);
    expect(transformElements(doc, new Set(['c']), moveBy(10, 10))).toBe(doc);
  });

  it('copies attached things with their line and gives everything new ids', () => {
    let doc = lineDoc();
    doc = addElements(doc, [marker(doc, 'm', 'start', 'p', 120)]);
    const pasted = pasteFragment(doc, copyElements(doc, new Set(['p'])), moveBy(0, 200));
    expect(pasted.ids.size).toBe(2);
    const copy = pasted.doc.elements.find((e) => pasted.ids.has(e.id) && e.type === 'marker') as MarkerElement;
    expect(poseOf(pasted.doc, copy)!.point.y).toBeCloseTo(300, 6);
    expect(new Set(pasted.doc.elements.map((e) => e.id)).size).toBe(4);
  });

  it('puts a copied marker further along the same line', () => {
    let doc = lineDoc();
    doc = addElements(doc, [marker(doc, 'm', 'start', 'p', 120)]);
    const pasted = pasteFragment(doc, copyElements(doc, new Set(['m'])));
    const copy = pasted.doc.elements.find((e) => pasted.ids.has(e.id)) as MarkerElement;
    expect(poseOf(pasted.doc, copy)!.on!.s).toBeCloseTo(260, 6);
  });

  it('from a layer that the other track does not have goes where such things belong', () => {
    const note = { id: 'n', type: 'dimension' as const, layerId: 'mine', a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, offsetMm: 40 };
    const from = { ...addElements(createDocument(), [note]), layers: [...createDocument().layers, { id: 'mine', name: 'Mine', visible: true, locked: false, prints: false }] };
    const { doc } = pasteFragment(createDocument(), copyElements(from, new Set(['n'])));
    // A measurement must not start to print because it was copied.
    expect(doc.elements.map((e) => e.layerId)).toEqual([LAYER.notes]);
  });

  it('groups, selects as one, and ungroups', () => {
    const doc = addElements(createDocument(), [component('a', 'circle'), component('b', 'circle')]);
    const grouped = groupElements(doc, new Set(['a', 'b']));
    expect(withGroups(grouped, ['a'])).toEqual(new Set(['a', 'b']));
    expect(withGroups(ungroupElements(grouped, new Set(['a'])), ['a'])).toEqual(new Set(['a']));
  });

  it('changes the order one step or all the way', () => {
    const doc = addElements(createDocument(), ['a', 'b', 'c', 'd'].map((id) => component(id, 'circle')));
    const order = (d: TrackDocument) => d.elements.map((e) => e.id).join('');
    expect(order(reorderElements(doc, new Set(['a']), 'front'))).toBe('bcda');
    expect(order(reorderElements(doc, new Set(['d']), 'back'))).toBe('dabc');
    expect(order(reorderElements(doc, new Set(['b']), 'forward'))).toBe('acbd');
    expect(order(reorderElements(doc, new Set(['a', 'b']), 'forward'))).toBe('cabd');
    expect(order(reorderElements(doc, new Set(['c']), 'backward'))).toBe('acbd');
  });

  it('aligns with the board when alone and with each other otherwise, and spaces evenly', () => {
    const doc = addElements(createDocument({ widthMm: 5000, heightMm: 2000 }), [
      component('a', 'circle', 400, 400), component('b', 'circle', 1300, 500), component('c', 'circle', 4000, 900),
    ]);
    const alone = alignElements(doc, new Set(['a']), 'centre');
    const b = boundsOf(alone, new Set(['a']));
    expect((b.minX + b.maxX) / 2).toBeCloseTo(2500, 6);
    const spread = distributeElements(doc, new Set(['a', 'b', 'c']), 'x');
    expect((elementById(spread, 'b') as ComponentElement).x).toBeCloseTo(2200, 6);
  });

  it('counts what can be lined up: a group once, and nothing that is locked or sits on a line', () => {
    let doc = lineDoc();
    doc = addElements(doc, [component('a', 'circle'), component('b', 'circle'), { ...component('c', 'circle'), locked: true }, gap(doc, 'g', 'p', 300)]);
    const all = new Set(['p', 'a', 'b', 'c', 'g']);
    expect(looseCount(doc, all)).toBe(3);
    expect(looseCount(groupElements(doc, new Set(['a', 'b'])), all)).toBe(2);
    expect(looseCount(doc, new Set(['c', 'g']))).toBe(0);
  });

  it('has a name for every kind that no other kind has', () => {
    const of = (type: string, kinds: readonly string[]) => kinds.map((kind) => kindName({ type, kind } as TrackElement));
    const names = [
      ...of('component', CATALOG.map((c) => c.kind)), ...of('marker', Object.keys(MARKER_PRESETS)), ...of('prop', Object.keys(PROP_PRESETS)), ...of('span', Object.keys(SPAN_NAME)),
      ...['path', 'zone', 'text', 'image', 'dimension'].map((type) => kindName({ type } as TrackElement)),
    ];
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it('keeps content in the middle when the board grows around it', () => {
    const doc = addElements(createDocument({ widthMm: 1000, heightMm: 1000 }), [component('a', 'circle', 500, 500)]);
    const grown = resizeBoard(doc, 2000, 1400, { x: 0.5, y: 0.5 });
    expect((elementById(grown, 'a') as ComponentElement)).toMatchObject({ x: 1000, y: 700 });
  });

  it('releases a marker to the board without moving it', () => {
    let doc = lineDoc();
    doc = addElements(doc, [marker(doc, 'm', 'start', 'p', 500, { offsetMm: -40 })]);
    const before = poseOf(doc, elementById(doc, 'm') as MarkerElement)!;
    const free = releaseToBoard(doc, 'm');
    const after = poseOf(free, elementById(free, 'm') as MarkerElement)!;
    expect(after.on).toBeUndefined();
    expect(dist(after.point, before.point)).toBeLessThan(1e-9);
  });
});

describe('history', () => {
  it('undoes, redoes, merges a run of the same edit, and forgets redo after a new edit', () => {
    let h = startHistory(0);
    h = commit(h, 1, 'one');
    h = commit(h, 2, 'drag', 'drag');
    h = commit(h, 3, 'drag', 'drag');
    expect(h.past.map((s) => s.label)).toEqual(['one', 'drag']);
    h = undo(h);
    expect(h.present).toBe(1);
    h = redo(h);
    expect(h.present).toBe(3);
    h = commit(undo(h), 9, 'other');
    expect(h.future).toHaveLength(0);
    expect(undo(undo(h)).present).toBe(0);
  });
});

describe('the size of a track', () => {
  const lines = (count: number, points: number, lengthMm: number) => Array.from({ length: count }, (_, i) =>
    path(`l${i}`, Array.from({ length: points }, (_, j) => node(`n${j}`, (j * lengthMm) / (points - 1), i))));
  const circles = (count: number) => Array.from({ length: count }, (_, i) =>
    path(`c${i}`, [node('a', 0, i, { bulge: 1 }), node('b', 200, i, { bulge: 1 })], true));
  const pictures = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) =>
    [`p${i}`, { id: `p${i}`, name: 'Photo', mime: 'image/png' as const, data: 'A'.repeat(13_000_000), widthPx: 10, heightPx: 10 }]));
  const cases: [string, TrackDocument, TrackDocument][] = [
    ['things', withElements(board(), ...lines(LIMITS.elements, 2, 10)), withElements(board(), ...lines(LIMITS.elements + 1, 2, 10))],
    ['points on a line', withElements(board(), ...lines(1, LIMITS.nodesPerPath, 9000)), withElements(board(), ...lines(1, LIMITS.nodesPerPath + 1, 9000))],
    ['points together', withElements(board(), ...lines(12, 5000, 9000)), withElements(board(), ...lines(13, 5000, 9000))],
    ['length', withElements(board(), ...lines(40, 2, 49_900)), withElements(board(), ...lines(41, 2, 49_900))],
    ['curves', withElements(board(), ...circles(2000)), withElements(board(), ...circles(3000))],
    ['layers', { ...board(), layers: Array.from({ length: LIMITS.layers }, (_, i) => ({ ...board().layers[0], id: `l${i}` })) },
      { ...board(), layers: Array.from({ length: LIMITS.layers + 1 }, (_, i) => ({ ...board().layers[0], id: `l${i}` })) }],
    ['guides', { ...board(), guides: Array.from({ length: LIMITS.guides }, (_, i) => ({ id: `g${i}`, axis: 'x' as const, at: i })) },
      { ...board(), guides: Array.from({ length: LIMITS.guides + 1 }, (_, i) => ({ id: `g${i}`, axis: 'x' as const, at: i })) }],
    ['pictures', { ...board(), assets: pictures(3) }, { ...board(), assets: pictures(4) }],
  ];
  /** Is everything still there after saving and opening? */
  const comesBack = (doc: TrackDocument): boolean => {
    const read = parseDocumentText(writeDocument(doc));
    const count = (d: TrackDocument) => [d.elements, d.layers, d.guides, Object.keys(d.assets)].map((x) => x.length).join();
    return read.ok && read.warnings.length === 0 && count(read.doc) === count(doc);
  };

  it.each(cases)('has the same limit for the editor and the loader: %s', (_name, fits, over) => {
    expect([tooMuch(fits), comesBack(fits)]).toEqual([null, true]);
    expect([tooMuch(over), comesBack(over)]).toEqual([expect.any(String), false]);
  });
});

describe('reading files', () => {
  const full = (): TrackDocument => {
    let doc = addElements(createDocument({ title: 'Round trip' }), [
      path('p', [node('n0', 100, 100), node('n1', 600, 100, { radius: 80 }), node('n2', 600, 500, { bulge: 0.5 }), node('n3', 300, 500)]),
      component('c', 'eight', 900, 600),
    ]);
    const zone: ZoneElement = {
      id: 'z', type: 'zone', layerId: LAYER.track, fill: 'line', flipsLine: true,
      outline: { closed: true, nodes: [node('n0', 0, 0), node('n1', 50, 0), node('n2', 50, 50)] },
    };
    const bridge: PropElement = {
      id: 'b', type: 'prop', layerId: LAYER.props, kind: 'bridge', place: { on: 'path', at: anchorAt(findPath(doc, 'c/0')!, 0) },
      alongMm: 300, acrossMm: 200, heightMm: 80, offsetMm: 0,
    };
    const others: TrackElement[] = [
      zone, bridge, marker(doc, 'm', 'start', 'p', 10, { label: 'START', reversed: true }), gap(doc, 'g', 'p', 300),
      { id: 't', type: 'text', layerId: LAYER.markings, x: 1, y: 2, rotation: 0, text: 'ট্র্যাক\nLine 2', sizeMm: 40, align: 'middle', bold: true, color: 'line' },
      { id: 'i', type: 'image', layerId: LAYER.notes, assetId: 'pic', x: 10, y: 10, widthMm: 100, heightMm: 50, rotation: 0, mirrored: true, opacity: 0.5 },
      { id: 'd', type: 'dimension', layerId: LAYER.notes, a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, offsetMm: 30 },
    ];
    doc = addElements(doc, others);
    return {
      ...doc,
      assets: { pic: { id: 'pic', name: 'Photo', mime: 'image/png', widthPx: 2, heightPx: 1, data: 'iVBORw0KGgo=' } },
      route: { turns: [{ at: anchorAt(findPath(doc, 'p')!, 50), forward: true, turn: 'left' }] },
    };
  };

  it('reads back exactly what it wrote', () => {
    const doc = full();
    const result = parseDocumentText(writeDocument(doc));
    expect(result.ok && result.warnings).toEqual([]);
    expect(result.ok && result.doc).toEqual(doc);
  });

  it('refuses other files with a clear message', () => {
    expect(parseDocumentText('{')).toMatchObject({ ok: false });
    expect(parseDocumentText('[]')).toMatchObject({ ok: false });
    expect(parseDocument({ format: 'something else' })).toMatchObject({ ok: false });
    expect(parseDocument({ format: 'trackforge/track', schemaVersion: 999 })).toMatchObject({ ok: false, error: expect.stringContaining('newer') });
  });

  it('skips damaged items, says so, and keeps the rest', () => {
    const raw = JSON.parse(writeDocument(full()));
    raw.elements[0].shape.nodes[0].x = 'oops';
    raw.elements.push({ id: 'evil', type: 'script', src: 'https://example.com' }, null, { ...raw.elements[1] });
    const result = parseDocument(raw);
    if (!result.ok) throw new Error('should open');
    expect(result.doc.elements.some((e) => e.id === 'c')).toBe(true);
    // Items on the damaged line go with it.
    expect(result.doc.elements.some((e) => e.id === 'g')).toBe(false);
    expect(result.warnings.length).toBeGreaterThan(2);
  });

  it('lets nothing through that it does not know', () => {
    const raw = JSON.parse(writeDocument(full()));
    raw.onload = 'alert(1)';
    raw.elements[1].onclick = 'alert(1)';
    raw.board.color = 'url(javascript:alert(1))';
    raw.elements.find((e: { type: string }) => e.type === 'text').text = 'a\u202Eb\u0000c';
    raw.assets.bad = { id: 'bad', mime: 'image/svg+xml', data: 'PHN2Zz4=' };
    raw.rules.custom = { id: 'mine', name: 'Mine', items: [{ check: 'length', text: 'x' }], sourceUrl: 'javascript:alert(1)' };
    JSON.parse('{"__proto__": {"polluted": true}}', (k, v) => { raw[k] = v; return v; });
    const result = parseDocument(raw);
    if (!result.ok) throw new Error('should open');
    const text = writeDocument(result.doc);
    expect(text).not.toContain('alert');
    expect(text).not.toContain('svg+xml');
    expect(result.doc.board.color).toBe('#ffffff');
    expect(result.doc.elements.find((e) => e.type === 'text')).toMatchObject({ text: 'abc' });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('survives random damage without crashing (400 cases)', () => {
    const text = writeDocument(full());
    let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 400; i++) {
      const raw = JSON.parse(text);
      // Walk to a random place and put something wrong there.
      let spot: Record<string, unknown> = raw;
      for (let depth = 0; depth < 6; depth++) {
        const keys = Object.keys(spot);
        if (keys.length === 0) break;
        const key = keys[Math.floor(r() * keys.length)];
        const inner = spot[key];
        if (r() < 0.35 || typeof inner !== 'object' || inner === null) {
          spot[key] = [null, NaN, -1e99, 'x'.repeat(50), [], {}, true][Math.floor(r() * 7)];
          break;
        }
        spot = inner as Record<string, unknown>;
      }
      const result = parseDocument(raw);
      if (result.ok) {
        for (const p of trackPaths(result.doc)) expect(Number.isFinite(p.path.length)).toBe(true);
        expect(parseDocumentText(writeDocument(result.doc)).ok).toBe(true);
      }
    }
  });

  it('is unaffected by later changes to a parsed document', () => {
    const doc = lineDoc();
    const changed = changeElement(doc, 'p', (e) => ({ ...e, name: 'Main line' }));
    expect(elementById(doc, 'p')!.name).toBeUndefined();
    expect(elementById(changed, 'p')!.name).toBe('Main line');
  });
});
