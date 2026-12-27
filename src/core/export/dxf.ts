/**
 * The track as DXF (AutoCAD R12), for CAD programs and cutters.
 *
 * Either the outline of everything that is visible, one layer for each colour, for cutting along. Or
 * the lines themselves: polylines along their middle that know their true width, with arcs that stay
 * arcs. Free curves become short straight pieces, because R12 has nothing better. DXF counts y
 * upwards, so the drawing is flipped to look the same.
 */
import type { HexColor, TrackDocument } from '../document/types';
import { insideOutline } from '../geometry/intersect';
import { flattenSegments } from '../geometry/path';
import { segEnd, segStart } from '../geometry/segment';
import { type Vec, cross, lerp, sub } from '../geometry/vec';
import { buildScene } from '../scene/build';
import { type Contour, type Scene, type ShapeNode, type TextNode, polygon, polyline } from '../scene/nodes';
import { LINE_HEIGHT, lineWidth } from '../text';
import { outlinesOf } from './outline';

const n = (v: number): string => (Math.round(v * 1e4) / 1e4).toString();

interface Vertex extends Vec {
  bulge: number;
}

function verticesOf(contour: Contour, straight: boolean): Vertex[] {
  const out: Vertex[] = [];
  for (const seg of contour.segs) {
    if (seg.kind === 'cubic' || (straight && seg.kind === 'arc')) {
      for (const p of flattenSegments([seg]).slice(0, -1)) out.push({ ...p, bulge: 0 });
    } else if (seg.kind === 'arc' && Math.abs(seg.sweep) > Math.PI) {
      // Half a circle at a time: large bulges lose precision.
      const half = { ...seg, sweep: seg.sweep / 2 };
      out.push({ ...segStart(half), bulge: -Math.tan(half.sweep / 4) }, { ...segEnd(half), bulge: -Math.tan(half.sweep / 4) });
    } else out.push({ ...segStart(seg), bulge: seg.kind === 'arc' ? -Math.tan(seg.sweep / 4) : 0 });
  }
  const last = contour.segs[contour.segs.length - 1];
  if (last && !contour.closed) out.push({ ...segEnd(last), bulge: 0 });
  return out;
}

/** The parts of a line inside an area, as straight pieces. DXF has no way to hide the rest of a line. */
function partsInside(contour: Contour, outline: readonly Vec[]): Contour[] {
  const points = flattenSegments(contour.segs);
  const runs: Vec[][] = [];
  let run: Vec[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const d = sub(b, a);
    const cuts = [0, 1];
    for (let j = 0; j < outline.length; j++) {
      const p = outline[j];
      const e = sub(outline[(j + 1) % outline.length], p);
      const slope = cross(d, e);
      if (Math.abs(slope) < 1e-12) continue;
      const t = cross(sub(p, a), e) / slope;
      const u = cross(sub(p, a), d) / slope;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
    }
    cuts.sort((x, y) => x - y);
    for (let k = 0; k < cuts.length - 1; k++) {
      if (cuts[k + 1] - cuts[k] < 1e-9) continue;
      if (insideOutline(outline, lerp(a, b, (cuts[k] + cuts[k + 1]) / 2))) {
        if (run.length === 0) run.push(lerp(a, b, cuts[k]));
        run.push(lerp(a, b, cuts[k + 1]));
      } else if (run.length > 0) {
        runs.push(run);
        run = [];
      }
    }
  }
  if (run.length > 0) runs.push(run);
  return runs.map(polyline);
}

/** LIGHT holds what has the colour of the board: the line inside a dark area. It lies on top of the rest. */
const LAYERS = ['BOARD', 'AREAS', 'TRACK', 'LIGHT', 'MARKERS', 'TEXT'] as const;
type LayerName = (typeof LAYERS)[number];

/** The layer of one colour among the outlines. */
const cutLayer = (color: HexColor): string => `CUT_${color.slice(1).toUpperCase()}`;

/** The closest of the numbered colours that every CAD program has. 7 is black or white, whichever can be seen. */
function numberOf(color: HexColor): number {
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const [lo, hi] = [Math.min(...rgb), Math.max(...rgb)];
  if (hi - lo < 40) return 7;
  // Red, green and blue each count as on when they are nearer to the strongest than to the weakest.
  const on = rgb.map((v) => v > (lo + hi) / 2);
  return [[true, false, false], [true, true, false], [false, true, false], [false, true, true], [false, false, true], [true, false, true]].findIndex((c) => c.every((x, i) => x === on[i])) + 1;
}

/** R12 files are plain ASCII. Everything else is written as a code that CAD programs turn back into the letter. */
const ascii = (text: string): string =>
  text.replace(/[^\x20-\x7e]/g, (c) => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);

/** The parts of a file, in the order they have to be written. */
class DxfFile {
  private readonly out: string[] = [];

  constructor(private readonly scene: Scene, layers: readonly (readonly [name: string, color: number])[]) {
    const { widthMm: w, heightMm: h } = scene;
    this.put(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$EXTMIN', 10, 0, 20, 0, 30, 0,
      9, '$EXTMAX', 10, n(w), 20, n(h), 30, 0, 0, 'ENDSEC');
    this.put(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, layers.length);
    for (const [layer, color] of layers) this.put(0, 'LAYER', 2, layer, 70, 0, 62, color, 6, 'CONTINUOUS');
    this.put(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    this.line(polygon([{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]), 'BOARD', 0);
  }

  private put(...pairs: (string | number)[]): void {
    for (let i = 0; i < pairs.length; i += 2) this.out.push(String(pairs[i]), String(pairs[i + 1]));
  }
  private readonly flip = (y: number): number => this.scene.heightMm - y;

  line(contour: Contour, layer: string, widthMm: number, straight = false): void {
    const vertices = verticesOf(contour, straight);
    if (vertices.length < 2) return;
    this.put(0, 'POLYLINE', 8, layer, 66, 1, 70, contour.closed ? 1 : 0, 10, 0, 20, 0, 30, 0, 40, n(widthMm), 41, n(widthMm));
    for (const v of vertices) this.put(0, 'VERTEX', 8, layer, 10, n(v.x), 20, n(this.flip(v.y)), 30, 0, 42, n(v.bulge));
    this.put(0, 'SEQEND', 8, layer);
  }

  text(node: TextNode): void {
    node.text.split('\n').forEach((text, i) => {
      const a = (node.rotation * Math.PI) / 180;
      const down = i * node.sizeMm * LINE_HEIGHT;
      const [x, y] = [node.x - Math.sin(a) * down, node.y + Math.cos(a) * down];
      // Some programs ignore the alignment and begin the text at the first point, so that one is the true beginning.
      const back = lineWidth(text, node.sizeMm, node.bold) * (node.align === 'start' ? 0 : node.align === 'middle' ? 0.5 : 1);
      this.put(0, 'TEXT', 8, 'TEXT', 10, n(x - Math.cos(a) * back), 20, n(this.flip(y - Math.sin(a) * back)), 30, 0, 40, n(node.sizeMm * 0.72),
        1, ascii(text), 50, n(-node.rotation),
        72, node.align === 'start' ? 0 : node.align === 'middle' ? 1 : 2, 11, n(x), 21, n(this.flip(y)), 31, 0);
    });
  }

  end(): string {
    this.put(0, 'ENDSEC', 0, 'EOF');
    return `${this.out.join('\r\n')}\r\n`;
  }
}

const printed = (doc: TrackDocument): Scene => buildScene(doc, { print: true, placementMarks: false });

/** The lines along their middle. `straight` writes arcs as short straight pieces, for programs that do not understand arcs in polylines. */
export function exportDxf(doc: TrackDocument, { straight = false }: { straight?: boolean } = {}): string {
  const scene = printed(doc);
  const file = new DxfFile(scene, LAYERS.map((name) => [name, 7]));
  const kinds = new Map(doc.elements.map((e) => [e.id, e.type]));
  const layerOf = (node: ShapeNode): LayerName => {
    if ((node.fill ?? node.stroke?.color) === scene.background) return 'LIGHT';
    const kind = kinds.get(node.id);
    return kind === 'zone' ? 'AREAS' : kind === 'marker' ? 'MARKERS' : 'TRACK';
  };
  for (const node of scene.nodes) {
    if (node.kind === 'shape') {
      for (const c of node.contours) file.line(c, layerOf(node), node.stroke?.widthMm ?? 0, straight);
    } else if (node.kind === 'clip') {
      const outline = flattenSegments(node.outline.segs);
      for (const child of node.children) {
        for (const c of child.contours) for (const part of partsInside(c, outline)) file.line(part, 'LIGHT', child.stroke?.widthMm ?? 0, straight);
      }
    } else if (node.kind === 'text') file.text(node);
  }
  return file.end();
}

/** The outlines of everything, for cutting along. Null when they cannot be worked out. */
export function exportDxfOutlines(doc: TrackDocument): string | null {
  const scene = printed(doc);
  const outlines = outlinesOf(scene);
  if (!outlines) return null;
  const file = new DxfFile(scene, [['BOARD', 7], ...outlines.map((o) => [cutLayer(o.color), numberOf(o.color)] as const), ['TEXT', 7]]);
  for (const { color, loops } of outlines) for (const loop of loops) file.line(polygon(loop), cutLayer(color), 0);
  for (const node of scene.nodes) if (node.kind === 'text') file.text(node);
  return file.end();
}
