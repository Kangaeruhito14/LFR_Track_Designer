import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { board, component, line, path, node, withElements } from '../../../tests/support/build';
import type { PathElement, TrackDocument, ZoneElement } from '../document/types';
import { exportSvg } from '../export/svg';
import * as B from '../geometry/bounds';
import { resolvePath } from '../geometry/path';
import { cubic, line as segLine, segEnd, segStart } from '../geometry/segment';
import { applyAffine, compose, keepsCircles } from './affine';
import { UNIT_MM, shapeOf } from './drawing';
import { addDrawing, openText, trackFromDrawing } from './index';
import { parseTransform, readSvg } from './svg';
import { parsePathData, svgArc } from './svg-path';
import { colorOf, lengthOf } from './svg-style';
import { parseXml } from './xml';

const svg = (body: string, attributes = 'width="1000mm" height="500mm" viewBox="0 0 1000 500"') =>
  `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${body}</svg>`;
const linesOf = (doc: TrackDocument) => doc.elements.filter((e): e is PathElement => e.type === 'path');
function open(text: string, scale = 1) {
  const opened = openText(text, 'My track.svg');
  if (opened.kind !== 'drawing') throw new Error(opened.kind === 'error' ? opened.message : 'opened as a track');
  return trackFromDrawing(opened.drawing, opened.name, scale);
}
/** A quarter circle, as every drawing program writes one. */
const K = 0.5522847498;

describe('XML', () => {
  it('reads elements, attributes and the five entities', () => {
    const x = parseXml('<!DOCTYPE svg [<!ENTITY a "b">]><!-- <g> --><a x="1 &amp; 2" y=\'&#65;&#x42;\'><b/>hi<![CDATA[<c>]]></a>')!;
    expect([x.name, x.attributes.get('x'), x.attributes.get('y'), x.children.length, x.text]).toEqual(['a', '1 & 2', 'AB', 1, 'hi<c>']);
  });

  it('never expands entities a file defines itself', () => {
    const bomb = '<!DOCTYPE x [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;">]><svg><text>&b;</text></svg>';
    expect(parseXml(bomb)!.children[0].text).toBe('&b;');
  });

  it('refuses text that is not XML, and nesting without end', () => {
    expect(parseXml('hello')).toBeNull();
    expect(parseXml('<a b=c>')).toBeNull();
    expect(parseXml('<g>'.repeat(5000))).toBeNull();
  });
});

describe('path data', () => {
  const round = (v: number) => Math.round(v * 100) / 100 + 0;
  const ends = (d: string) => parsePathData(d).map((c) => [segStart(c.segs[0]), ...c.segs.map(segEnd)].map((p) => [round(p.x), round(p.y)]));

  it('reads absolute, relative and repeated commands', () => {
    expect(ends('M10 10 L20 10 20 20')).toEqual([[[10, 10], [20, 10], [20, 20]]]);
    expect(ends('m10,10 10,0 0,10h-5v5')).toEqual([[[10, 10], [20, 10], [20, 20], [15, 20], [15, 25]]]);
  });

  it('reads numbers written without spaces', () => {
    expect(ends('M.5.5L-1-1')).toEqual([[[0.5, 0.5], [-1, -1]]]);
    expect(ends('M0 0a10 10 0 0110 10')).toEqual([[[0, 0], [10, 10]]]);
  });

  it('closes shapes and goes on from their start', () => {
    const c = parsePathData('M0 0H10V10Zl-5-5');
    expect(c.map((x) => x.closed)).toEqual([true, false]);
    expect(segStart(c[1].segs[0])).toEqual({ x: 0, y: 0 });
  });

  it('continues curves smoothly', () => {
    const [c] = parsePathData('M0 0C0 10 10 10 10 0S20 -10 20 0');
    expect(c.segs[1]).toMatchObject({ c1: { x: 10, y: -10 } });
  });

  it('keeps everything before a mistake', () => {
    expect(ends('M0 0L10 0L10 oops')).toEqual([[[0, 0], [10, 0]]]);
    expect(parsePathData('M0 0L1e999 0')).toEqual([]);
  });

  it('keeps circular arcs exact, both ways round and both sizes', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 10, y: 0 };
    for (const [large, clockwise, middle] of [[false, true, -1], [false, false, 1], [true, true, -1], [true, false, 1]] as const) {
      const [seg] = svgArc(a, 10, 10, 0, large, clockwise, b);
      if (seg.kind !== 'arc') throw new Error('not an arc');
      expect(seg.r).toBeCloseTo(10, 9);
      expect(segEnd(seg).x).toBeCloseTo(10, 9);
      expect(segEnd(seg).y).toBeCloseTo(0, 9);
      expect(Math.abs(seg.sweep) > Math.PI).toBe(large);
      const mid = { x: seg.c.x + 10 * Math.cos(seg.start + seg.sweep / 2), y: seg.c.y + 10 * Math.sin(seg.start + seg.sweep / 2) };
      expect(Math.sign(mid.y)).toBe(middle);
    }
  });

  it('grows an arc that is too small to reach, as SVG asks for', () => {
    const [seg] = svgArc({ x: 0, y: 0 }, 1, 1, 0, false, true, { x: 10, y: 0 });
    expect(seg).toMatchObject({ kind: 'arc', r: 5 });
  });
});

describe('transforms and styles', () => {
  it('applies steps from right to left', () => {
    const p = applyAffine(parseTransform('translate(10 20) rotate(90) scale(2)'), { x: 1, y: 0 });
    expect(p.x).toBeCloseTo(10, 9);
    expect(p.y).toBeCloseTo(22, 9);
    expect(applyAffine(parseTransform('rotate(180, 5, 5)'), { x: 0, y: 0 }).x).toBeCloseTo(10, 9);
  });

  it('knows which transforms keep circles round', () => {
    expect(keepsCircles(parseTransform('rotate(33) scale(3) translate(5)'))).toBe(true);
    expect(keepsCircles(parseTransform('scale(1 -1)'))).toBe(true);
    expect(keepsCircles(parseTransform('scale(1 2)'))).toBe(false);
    expect(keepsCircles(compose(parseTransform('skewX(10)'), parseTransform('rotate(5)')))).toBe(false);
  });

  it('reads colours and lengths', () => {
    expect([colorOf('#ABC'), colorOf('rgb(255, 0,10)'), colorOf('none'), colorOf('black'), colorOf('url(#x)')]).toEqual(['#aabbcc', '#ff000a', null, '#000000', '#000000']);
    expect(lengthOf('25.4mm')!.px).toBeCloseTo(96, 9);
    expect(lengthOf('50%')).toBeNull();
    expect(lengthOf('constructor')).toBeNull();
  });
});

describe('SVG files', () => {
  it('come in at their true size', () => {
    const { doc } = open(svg('<path d="M100 100H900" fill="none" stroke="#000" stroke-width="20"/>'));
    expect([doc.board.widthMm, doc.board.heightMm, doc.line.widthMm]).toEqual([1000, 500, 20]);
    const b = resolvePath(linesOf(doc)[0].shape).bounds;
    expect([b.minX, b.maxX]).toEqual([100, 900]);
    expect(linesOf(doc)[0].widthMm).toBeUndefined();
  });

  it('read centimetres, inches and Illustrator points', () => {
    const l = '<line x1="0" y1="0" x2="72" y2="0" stroke="#000"/>';
    expect(readSvg(svg(l, 'width="24cm" height="12cm" viewBox="0 0 240 120"'))!.widthMm).toBeCloseTo(240, 9);
    const inches = readSvg(svg(l, 'width="10in" height="5in" viewBox="0 0 10 5"'))!;
    expect(inches.widthMm).toBeCloseTo(254, 9);
    expect(inches.unitMm).toBeNull();
    const illustrator = readSvg(`<!-- Generator: Adobe Illustrator 27.0 -->${svg(l, 'viewBox="0 0 720 360"')}`)!;
    expect(illustrator.widthMm).toBeCloseTo(254, 9);
    expect(illustrator.unitMm).toBe(UNIT_MM.pt);
    // This is how "Export As" writes a file. It does not name the program, only the layers.
    expect(readSvg(`<svg id="Layer_1" data-name="Layer 1" viewBox="0 0 720 360">${l}</svg>`)!.widthMm).toBeCloseTo(254, 9);
    expect(readSvg(svg(l, 'viewBox="0 0 960 480"'))!.unitMm).toBe(UNIT_MM.px);
  });

  it('come into the middle of an open track, where lines of its width follow it', () => {
    const opened = openText(svg('<path d="M100 100H900" fill="none" stroke="#000" stroke-width="10"/><path d="M100 400H900" fill="none" stroke="#000" stroke-width="5"/>'));
    if (opened.kind !== 'drawing') throw new Error(opened.kind);
    const before = withElements(board(4000, 2000), line('a', [[0, 0], [100, 0]]));
    const { doc, ids, notes } = addDrawing(before, opened.drawing, 2);
    expect(notes).toEqual([]);
    expect(doc.elements[0]).toBe(before.elements[0]);
    const added = linesOf(doc).filter((e) => ids.has(e.id));
    expect(added.map((e) => [e.widthMm, resolvePath(e.shape).bounds.minX, resolvePath(e.shape).bounds.minY])).toEqual([[undefined, 1200, 700], [10, 1200, 1300]]);
  });

  it('follow nested groups, transforms, style sheets and copies', () => {
    const { doc } = open(svg(`
      <style>.track{fill:none;stroke:#000;stroke-width:10px} #thin{stroke-width:5}</style>
      <defs><path id="p" d="M0 0H100"/></defs>
      <g transform="translate(100 100)"><g transform="rotate(90)"><path class="track" d="M0 0H200"/></g></g>
      <path id="thin" class="track" d="M500 100H600"/>
      <use href="#p" x="300" y="300" class="track"/>
      <g style="display:none"><path class="track" d="M0 0H999"/></g>`));
    const boxes = linesOf(doc).map((e) => resolvePath(e.shape).bounds);
    expect(boxes).toHaveLength(3);
    expect([boxes[0].minX, boxes[0].minY, boxes[0].maxX, boxes[0].maxY].map(Math.round)).toEqual([100, 100, 100, 300]);
    expect(linesOf(doc).map((e) => e.widthMm)).toEqual([undefined, 5, undefined]);
    expect([boxes[2].minX, boxes[2].maxX]).toEqual([300, 400]);
  });

  it('stop at copies of themselves', () => {
    expect(readSvg(svg('<g id="a"><use href="#a"/><use href="#a"/><path d="M0 0H9" stroke="#000"/></g>'))!.shapes.length).toBeLessThan(200);
  });

  it('turn drawn bends into corners with a radius', () => {
    // 200 mm right, a quarter circle of 100 mm, 200 mm down, the way Illustrator writes it.
    const k = 100 * K;
    const { doc } = open(svg(`<path fill="none" stroke="#000" stroke-width="20" d="M100 100H300C${300 + k} 100 400 ${200 - k} 400 200V400"/>`));
    const { nodes, closed } = linesOf(doc)[0].shape;
    expect(closed).toBe(false);
    expect(nodes).toHaveLength(3);
    expect(nodes[1].x).toBeCloseTo(400, 1);
    expect(nodes[1].y).toBeCloseTo(100, 1);
    expect(nodes[1].radius).toBeCloseTo(100, 0);
  });

  it('turn a circle of four curves into one lap of arcs', () => {
    const [r, k] = [100, 100 * K];
    const d = `M${r} 0C${r} ${k} ${k} ${r} 0 ${r}S${-r} ${k} ${-r} 0 ${-k} ${-r} 0 ${-r} ${r} ${-k} ${r} 0Z`;
    const { doc } = open(svg(`<path transform="translate(300 200)" fill="none" stroke="#000" stroke-width="20" d="${d}"/>`));
    const resolved = resolvePath(linesOf(doc)[0].shape);
    expect(resolved.pieces.every((p) => p.seg.kind === 'arc')).toBe(true);
    expect(resolved.pieces.length).toBeLessThanOrEqual(4);
    expect(resolved.length).toBeCloseTo(2 * Math.PI * 100, 0);
  });

  it('bring filled shapes in as areas, with their holes', () => {
    const { doc, notes } = open(svg('<path d="M100 100H400V300H100ZM200 150H300V250H200Z"/>'));
    const zones = doc.elements.filter((e): e is ZoneElement => e.type === 'zone');
    expect(zones.map((z) => z.fill)).toEqual(['line', 'board']);
    expect(notes.join(' ')).toContain('areas');
  });

  it('say what they left out', () => {
    const { notes } = open(svg('<path d="M0 0H9" stroke="#000"/><text>hi</text><image href="x.png"/><path d="M0 0H9" fill="none" stroke="#fff"/>'));
    const all = notes.join(' ');
    expect(all).toContain('1 text');
    expect(all).toContain('1 embedded picture');
    expect(all).toContain('1 light line');
  });

  it('scale everything together', () => {
    const { doc } = open(svg('<path d="M100 100H900" fill="none" stroke="#000" stroke-width="20" stroke-dasharray="40 20"/>'), 2);
    expect([doc.board.widthMm, doc.line.widthMm, linesOf(doc)[0].dash]).toEqual([2000, 40, { onMm: 80, offMm: 40 }]);
  });

  it('come back the same after a trip through this program', () => {
    const before = withElements(board(2400, 1200),
      path('a', [node('p', 200, 200), node('q', 1200, 200, { radius: 150 }), node('r', 1200, 900, { bulge: 0.6 }), node('s', 600, 900)]),
      component('c', 'eight', 1700, 600, { radius: 200 }), line('b', [[100, 1000], [500, 1100]]));
    const { doc } = open(exportSvg(before));
    expect([doc.board.widthMm, doc.board.heightMm, doc.line.widthMm]).toEqual([2400, 1200, 20]);
    const p = linesOf(doc)[0].shape.nodes;
    expect(p).toHaveLength(4);
    expect(p[1].radius).toBeCloseTo(150, 1);
    expect(p[2].bulge).toBeCloseTo(0.6, 2);
    const length = (d: TrackDocument) => linesOf(d).reduce((s, e) => s + resolvePath(e.shape).length, 0);
    const eight = 2 * 2 * Math.PI * 200;
    expect(length(doc)).toBeGreaterThan(length(before) + eight * 0.7);
  });
});

describe('recognising shapes', () => {
  it('leaves real free curves alone', () => {
    const s = shapeOf({ closed: false, segs: [cubic({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 })] })!;
    expect(s.nodes[0].out).toEqual({ x: 100, y: 0 });
    expect(s.nodes[1].in).toEqual({ x: -100, y: 0 });
  });

  it('joins pieces of one straight line', () => {
    const p = [0, 10, 20, 30].map((x) => ({ x, y: 5 }));
    expect(shapeOf({ closed: false, segs: [segLine(p[0], p[1]), segLine(p[1], p[2]), segLine(p[2], p[3])] })!.nodes).toHaveLength(2);
  });
});

describe('files from the first version', () => {
  it('that are damaged give back what is left, and say what is lost', () => {
    const opened = openText(readFileSync('tests/fixtures/legacy/complex_lfr_track.tfg', 'utf8'), 'complex_lfr_track.tfg');
    if (opened.kind !== 'drawing') throw new Error(opened.kind);
    const { doc, notes } = trackFromDrawing(opened.drawing, opened.name);
    expect(doc.title).toBe('complex_lfr_track');
    expect(doc.elements.filter((e) => e.type === 'zone')).toHaveLength(3);
    expect(notes.join(' ')).toContain('1 object is damaged');
  });

  it('are refused when nothing in them can be read', () => {
    const opened = openText('{"objects":[{"type":"path","path":[["M",1,null]]}]}');
    expect(opened.kind === 'error' ? opened.message : opened.kind).toContain('1 object is damaged');
  });

  it('keep position, size, turn and scale', () => {
    const file = {
      version: '1.0.0', generator: 'TrackForge', meta: { canvasWidth: 3000, canvasHeight: 2000 },
      canvas: {
        objects: [
          { type: 'Path', originX: 'left', originY: 'top', left: 490, top: 290, width: 400, height: 0, strokeWidth: 20, stroke: '#000000', fill: '', path: [['M', 0, 0], ['L', 400, 0]] },
          { type: 'circle', originX: 'center', originY: 'center', left: 1500, top: 1000, radius: 100, scaleX: 2, scaleY: 2, stroke: '#000', strokeWidth: 10, fill: null },
          {
            type: 'group', originX: 'center', originY: 'center', left: 500, top: 300, angle: 90, width: 100, height: 300, data: { type: 'marker', markerType: 'start' },
            objects: [{ type: 'rect', width: 100, height: 300 }],
          },
        ],
      },
    };
    const { doc } = open(JSON.stringify(file));
    expect([doc.board.widthMm, doc.board.heightMm]).toEqual([3000, 2000]);
    const [a, c] = linesOf(doc).map((e) => resolvePath(e.shape).bounds);
    expect([a.minX, a.minY, a.maxX, a.maxY]).toEqual([500, 300, 900, 300]);
    expect([B.width(c), B.center(c).x, B.center(c).y]).toEqual([400, 1500, 1000]);
    expect(doc.elements.find((e) => e.type === 'marker')).toMatchObject({ kind: 'start', place: { on: 'board', x: 500, y: 300, rotation: 90 } });
  });
});

describe('opening any file', () => {
  it('tells track files, drawings and everything else apart', () => {
    expect(openText(JSON.stringify(board())).kind).toBe('track');
    expect(openText(`\ufeff\n${svg('<path d="M0 0H9" stroke="#000"/>')}`).kind).toBe('drawing');
    expect(openText('%PDF-1.4').kind).toBe('error');
    expect(openText('{"objects": 3}').kind).toBe('error');
    expect(openText('null').kind).toBe('error');
    expect(openText(svg('')).kind).toBe('error');
  });
});
