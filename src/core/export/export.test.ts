import { describe, expect, it } from 'vitest';
import { add, board, component, gap, line, marker, node, path, withElements } from '../../../tests/support/build';
import type { TextElement, TrackDocument, ZoneElement } from '../document/types';
import { buildScene } from '../scene/build';
import { DEFAULT_PRINT } from '../print/options';
import { planPrint } from '../print/plan';
import { exportCsv } from './csv';
import { exportDxf, exportDxfOutlines } from './dxf';
import { pagesToPdf } from './pdf';
import { plainJpeg } from './pdf/pictures';
import { literal, toWinAnsi, unicodeString } from './pdf/strings';
import { exportSvg, exportSvgOutlines } from './svg';

const text = (value: string, extra: Partial<TextElement> = {}): TextElement =>
  ({ id: 't', type: 'text', layerId: 'markings', x: 100, y: 100, rotation: 0, text: value, sizeMm: 40, align: 'start', bold: false, color: 'line', ...extra });
const dark = (): ZoneElement => ({
  id: 'z', type: 'zone', layerId: 'track', fill: 'line', flipsLine: true,
  outline: { closed: true, nodes: [node('a', 400, 100), node('b', 700, 100), node('c', 700, 300), node('d', 400, 300)] },
});
const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');
async function pdfOf(doc: TrackDocument, options = {}) {
  const scene = buildScene(doc, { print: true });
  const plan = planPrint(doc, scene, { ...DEFAULT_PRINT, ...options });
  return { ...(await pagesToPdf(plan.pages, scene, { title: doc.title, date: new Date('2026-12-27T10:00:00Z'), assets: doc.assets })), plan };
}

describe('SVG files', () => {
  it('state their size in millimetres', () => {
    expect(exportSvg(board(2400, 1200))).toContain('width="2400mm" height="1200mm" viewBox="0 0 2400 1200"');
  });

  it('escape everything a person typed', () => {
    const doc = { ...withElements(board(), text('<script>alert("x")</script> & \'y\'')), title: '</title><script>1</script>' };
    const svg = exportSvg(doc);
    expect(svg).not.toContain('<script');
    expect(svg).toContain('&#60;script&#62;');
  });

  it('split nearly full circles, which SVG cannot draw in one go', () => {
    const svg = exportSvg(withElements(board(), component('c', 'circle', 500, 500, { radius: 300 })));
    expect(svg.match(/A300 300/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it('can leave the board out', () => {
    expect(exportSvg(board(), { transparent: true })).not.toContain('<rect');
  });
});

describe('DXF files', () => {
  const pairs = (dxf: string) => {
    const l = dxf.trimEnd().split('\r\n');
    return Array.from({ length: l.length / 2 }, (_, i) => [Number(l[2 * i]), l[2 * i + 1]] as const);
  };

  it('are pairs of a code and a value, and end properly', () => {
    const p = pairs(exportDxf(withElements(board(), component('c', 'eight', 1000, 700), text('é – 1'))));
    expect(p.every(([code]) => Number.isInteger(code))).toBe(true);
    expect(p[p.length - 1]).toEqual([0, 'EOF']);
    expect(p.filter(([c, v]) => c === 0 && v === 'POLYLINE').length).toBe(p.filter(([c, v]) => c === 0 && v === 'SEQEND').length);
  });

  it('flip y, keep the line width, and turn bends the right way', () => {
    // Travels right, then bends to the right, which is down on the board.
    const doc = withElements(board(1000, 500), path('a', [node('a', 100, 100), node('b', 500, 100, { bulge: Math.tan(Math.PI / 8) }), node('c', 600, 200)]));
    const p = pairs(exportDxf(doc));
    const from = p.findIndex(([c, v]) => c === 8 && v === 'TRACK') - 1;
    const track = p.slice(from);
    expect(track.find(([c]) => c === 40)![1]).toBe('20');
    const xs = track.filter(([c]) => c === 10).map(([, v]) => Number(v)).slice(1);
    const ys = track.filter(([c]) => c === 20).map(([, v]) => Number(v)).slice(1);
    expect(xs.slice(0, 3)).toEqual([100, 500, 600]);
    expect(ys.slice(0, 3)).toEqual([400, 400, 300]);
    // Clockwise is negative in DXF.
    expect(track.filter(([c]) => c === 42).map(([, v]) => Number(v))[1]).toBeCloseTo(-Math.tan(Math.PI / 8), 3);
  });

  it('cut the light line at the edge of a dark area', () => {
    const p = pairs(exportDxf(withElements(board(1200, 400), line('a', [[100, 200], [1100, 200]]), dark())));
    const from = p.findIndex(([c, v], i) => c === 8 && v === 'LIGHT' && p[i - 1][1] === 'POLYLINE');
    const xs = p.slice(from).filter(([c]) => c === 10).map(([, v]) => Number(v));
    expect(xs.slice(1, 3)).toEqual([400, 700]);
  });

  it('write letters beyond ASCII as codes, and arcs as straight pieces when asked', () => {
    const doc = withElements(board(), component('c', 'circle', 800, 800), text('é\nপ'));
    expect(exportDxf(doc)).toContain('\\U+00E9');
    expect(/[^\x00-\x7f]/.test(exportDxf(doc))).toBe(false);
    const bulges = (dxf: string) => pairs(dxf).filter(([c, v]) => c === 42 && v !== '0').length;
    expect(bulges(exportDxf(doc))).toBeGreaterThan(0);
    expect(bulges(exportDxf(doc, { straight: true }))).toBe(0);
  });
});

describe('outlines to cut along', () => {
  const doc = add(
    withElements(board(1200, 400), line('a', [[100, 200], [1100, 200]]), line('b', [[600, 50], [600, 350]]), text('START')),
    (d) => marker(d, 'm', 'turn', 'a', 100, { alongMm: 25, acrossMm: 25, offsetMm: 40, color: '#00a651' }),
  );

  it('are closed lines without a width in DXF, one layer for each colour', () => {
    const dxf = exportDxfOutlines(doc)!;
    const lines = dxf.split('0\r\nPOLYLINE\r\n').slice(1);
    expect(lines.map((l) => l.split('\r\n')[1])).toEqual(['BOARD', 'CUT_000000', 'CUT_00A651']);
    for (const l of lines) expect(l).toMatch(/^8\r\n\w+\r\n66\r\n1\r\n70\r\n1\r\n10\r\n0\r\n20\r\n0\r\n30\r\n0\r\n40\r\n0\r\n41\r\n0\r\n/);
    // The cross is one piece with twelve corners.
    expect(lines[1].match(/VERTEX/g)).toHaveLength(12);
    // Green is colour 3 of every CAD program, black and white share number 7.
    expect(dxf).toContain('LAYER\r\n2\r\nCUT_00A651\r\n70\r\n0\r\n62\r\n3\r\n');
    expect(dxf).toContain('LAYER\r\n2\r\nCUT_000000\r\n70\r\n0\r\n62\r\n7\r\n');
    expect(dxf).toContain('START');
  });

  it('are filled shapes without strokes in SVG', () => {
    const svg = exportSvgOutlines(doc)!;
    expect(svg).not.toContain('stroke');
    expect(svg.match(/<path /g)).toHaveLength(2);
    expect(svg).toContain('fill="#00a651"');
    expect(svg).toContain('START');
  });
});

describe('CSV files', () => {
  it('list the route from start to finish', () => {
    let doc = withElements(board(), line('a', [[100, 200], [1100, 200]]));
    doc = add(doc, (d) => marker(d, 's', 'start', 'a', 0), (d) => marker(d, 'f', 'finish', 'a', 1000));
    const rows = exportCsv(doc, 100)!.trim().split('\r\n');
    expect(rows).toHaveLength(12);
    expect(rows[1]).toBe('0,100,200,0,0,');
    expect(rows[11].startsWith('1000,1100,200')).toBe(true);
    expect(exportCsv(board())).toBeNull();
  });
});

describe('PDF files', () => {
  it('have a table that points at every object', async () => {
    const { bytes } = await pdfOf(withElements(board(), line('a', [[100, 200], [1100, 200]]), text('Hello')));
    const raw = latin1(bytes);
    const table = Number(/startxref\n(\d+)\n%%EOF/.exec(raw)![1]);
    expect(raw.slice(table, table + 4)).toBe('xref');
    const rows = raw.slice(table).match(/\d{10} 00000 n /g)!;
    rows.forEach((row, i) => expect(raw.startsWith(`${i + 1} 0 obj`, Number(row.slice(0, 10)))).toBe(true));
  });

  it('are as large as the board, and grow the unit for boards beyond 5 m', async () => {
    const size = (raw: string) => /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(raw)!.slice(1).map((v) => (Number(v) / 72) * 25.4);
    const small = latin1((await pdfOf(withElements(board(2400, 1200), line('a', [[0, 0], [9, 9]])))).bytes);
    expect(size(small)[0]).toBeCloseTo(2400, 2);
    expect(size(small)[1]).toBeCloseTo(1200, 2);
    expect(small).not.toContain('UserUnit');
    const large = latin1((await pdfOf(withElements(board(12000, 3000), line('a', [[0, 0], [9, 9]])))).bytes);
    const unit = Number(/\/UserUnit (\d+)/.exec(large)![1]);
    expect(size(large)[0] * unit).toBeCloseTo(12000, 1);
  });

  it('store the board once, however many pages there are', async () => {
    const doc = withElements(board(2400, 1200), component('c', 'eight', 1200, 600));
    const { bytes, plan } = await pdfOf(doc, { layout: 'tiles' });
    expect(plan.pages.length).toBeGreaterThan(10);
    expect(latin1(bytes).match(/\/Subtype \/Form/g)).toHaveLength(1);
  });

  it('say how many things they had to leave out', async () => {
    expect((await pdfOf(withElements(board(), text('পথ')))).skipped).toBe(1);
    expect((await pdfOf(withElements(board(), text('Ziel – fertig')))).skipped).toBe(0);
  });

  it('encode text so that brackets cannot end a string', () => {
    expect(literal(toWinAnsi('a(b)\\c')!)).toBe('(a\\(b\\)\\\\c)');
    expect(literal(toWinAnsi('é–€')!)).toBe('(\\351\\226\\200)');
    expect(toWinAnsi('পথ')).toBeNull();
    expect(toWinAnsi('\u0000')).toBeNull();
    expect(unicodeString('Aé')).toBe('<FEFF004100E9>');
  });

  it('only pass on JPEG files that every reader shows the same way', () => {
    const jpeg = (...rest: number[]) => Uint8Array.from([0xff, 0xd8, ...rest, ...new Array(20).fill(0)]);
    const frame = (colors: number) => [0xff, 0xc0, 0, 11, 8, 0, 20, 0, 30, colors];
    expect(plainJpeg(jpeg(...frame(3)))).toEqual({ heightPx: 20, widthPx: 30, colors: 3 });
    expect(plainJpeg(jpeg(...frame(4)))).toBeNull();
    expect(plainJpeg(jpeg(0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0, ...frame(3)))).toBeNull();
    expect(plainJpeg(Uint8Array.from([1, 2, 3]))).toBeNull();
  });
});

it('leaves a gap in every format', async () => {
  const doc = add(withElements(board(1200, 400), line('a', [[100, 200], [1100, 200]])), (d) => gap(d, 'g', 'a', 500, 100));
  expect(exportSvg(doc)).toContain('M100 200L550 200M650 200L1100 200');
  expect(exportDxf(doc).match(/TRACK\r\n66/g)).toHaveLength(2);
});
