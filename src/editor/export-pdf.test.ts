/**
 * PDF export tests.
 *
 * The point of these is the word "vector". The previous exporter was labelled
 * "Vector PDF" and rasterised through html2canvas, so the first test asserts
 * the output contains real path operators and no embedded image — a claim the
 * old implementation could not have passed.
 */
import { describe, expect, it } from 'vitest';
import { buildTrackPDF, chooseScale, paperExtent, DEFAULT_PRINT_OPTIONS } from './export-pdf';
import { extractTrackModel } from './track-model';

/** A 1 m square circuit with a start and a finish, in a 6 m arena. */
function squareTrack() {
  return extractTrackModel(
    {
      objects: [
        {
          type: 'path', left: 1000, top: 1000, scaleX: 1, scaleY: 1, name: 'Circuit',
          path: [['M', 0, 0], ['L', 1000, 0], ['L', 1000, 1000], ['L', 0, 1000], ['L', 0, 0], ['z']],
        },
        { type: 'rect', left: 1000, top: 980, width: 40, height: 60, scaleX: 1, scaleY: 1,
          data: { type: 'marker', markerType: 'start' } },
        { type: 'rect', left: 1900, top: 980, width: 40, height: 60, scaleX: 1, scaleY: 1,
          data: { type: 'marker', markerType: 'finish' } },
      ],
    },
    { arenaWidthMm: 6000, arenaHeightMm: 6000, trackWidthMm: 20 },
  );
}

const raw = (doc: ReturnType<typeof buildTrackPDF>) =>
  Buffer.from(doc.output('arraybuffer')).toString('latin1');

describe('the PDF is actually vector', () => {
  it('emits path operators, not an embedded image', () => {
    const pdf = raw(buildTrackPDF(squareTrack(), { projectName: 'Square' }));
    // PDF path operators: m = moveto, l = lineto, S = stroke.
    expect(pdf).toMatch(/\d+\.\d+ \d+\.\d+ l/);
    expect(pdf).toMatch(/\d+\.\d+ \d+\.\d+ m/);
    expect(pdf).not.toContain('/Subtype /Image');
    expect(pdf).not.toContain('/DCTDecode');
  });

  it('is a well-formed PDF', () => {
    const pdf = raw(buildTrackPDF(squareTrack()));
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
  });
});

describe('the title block states what was drawn', () => {
  it('prints the scale, the arena and the measured length', () => {
    const pdf = raw(buildTrackPDF(squareTrack(), { projectName: 'Regional Final' }));
    expect(pdf).toContain('Regional Final');
    expect(pdf).toMatch(/Scale 1:\d+/);
    expect(pdf).toContain('6000');       // arena
    expect(pdf).toContain('4.00 m');     // four 1 m sides
  });

  it('can be turned off', () => {
    const pdf = raw(buildTrackPDF(squareTrack(), { projectName: 'Hidden', titleBlock: false }));
    expect(pdf).not.toContain('Hidden');
  });
});

describe('scale selection', () => {
  it('picks a scale a drafter would write', () => {
    // 4 m of content onto ~273 x 174 mm of drawable A4 landscape.
    const s = chooseScale({ width: 4000, height: 4000 }, { w: 273, h: 174 });
    expect([25, 50, 100]).toContain(s);
  });

  it('picks 1:1 when the drawing already fits', () => {
    expect(chooseScale({ width: 100, height: 80 }, { w: 273, h: 174 })).toBe(1);
  });

  it('honours an explicit scale', () => {
    const pdf = raw(buildTrackPDF(squareTrack(), { scaleDenominator: 50 }));
    expect(pdf).toContain('Scale 1:50');
  });
});

describe('paper handling', () => {
  it('swaps the axes for landscape', () => {
    expect(paperExtent('a4', 'portrait')).toEqual({ w: 210, h: 297 });
    expect(paperExtent('a4', 'landscape')).toEqual({ w: 297, h: 210 });
  });

  it('tiles a 1:1 drawing that cannot fit one sheet', () => {
    const doc = buildTrackPDF(squareTrack(), { scaleDenominator: 1, tile: true, paper: 'a4' });
    // 1000 mm of track at 1:1 needs several A4 sheets in both directions.
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  });

  it('stays on one sheet when it fits', () => {
    const doc = buildTrackPDF(squareTrack(), { scaleDenominator: 'fit', tile: false });
    expect(doc.getNumberOfPages()).toBe(1);
  });
});

describe('defaults are sane', () => {
  it('defaults to a fitted, dimensioned, titled A4 landscape sheet', () => {
    expect(DEFAULT_PRINT_OPTIONS.paper).toBe('a4');
    expect(DEFAULT_PRINT_OPTIONS.orientation).toBe('landscape');
    expect(DEFAULT_PRINT_OPTIONS.scaleDenominator).toBe('fit');
    expect(DEFAULT_PRINT_OPTIONS.dimensions).toBe(true);
  });
});
