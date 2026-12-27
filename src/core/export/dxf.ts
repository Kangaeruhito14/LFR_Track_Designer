/**
 * The track as DXF (AutoCAD R12), for CAD programs, plotters and CNC machines.
 *
 * Lines are polylines along their middle, with their true width. Arcs stay arcs. Free curves become
 * short straight pieces, because R12 has nothing better. DXF counts y upwards, so the drawing is
 * flipped to look the same.
 */
import type { TrackDocument } from '../document/types';
import { insideOutline } from '../geometry/intersect';
import { flattenSegments } from '../geometry/path';
import { segEnd, segStart } from '../geometry/segment';
import { type Vec, cross, lerp, sub } from '../geometry/vec';
import { buildScene } from '../scene/build';
import { type Contour, type ShapeNode, polyline } from '../scene/nodes';
import { LINE_HEIGHT, lineWidth } from '../text';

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

/** LIGHT holds what has the colour of the board: the line inside a dark area. Cut or print it last. */
const LAYERS = ['BOARD', 'AREAS', 'TRACK', 'LIGHT', 'MARKERS', 'TEXT'] as const;
type LayerName = (typeof LAYERS)[number];

/** R12 files are plain ASCII. Everything else is written as a code that CAD programs turn back into the letter. */
const ascii = (text: string): string =>
  text.replace(/[^\x20-\x7e]/g, (c) => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);

export interface DxfOptions {
  /** Writes arcs as short straight pieces, for programs that do not understand arcs in polylines. */
  readonly straight?: boolean;
}

export function exportDxf(doc: TrackDocument, options: DxfOptions = {}): string {
  const scene = buildScene(doc, { print: true, placementMarks: false });
  const kinds = new Map(doc.elements.map((e) => [e.id, e.type]));
  const flip = (y: number) => scene.heightMm - y;
  const out: string[] = [];
  const put = (...pairs: (string | number)[]) => {
    for (let i = 0; i < pairs.length; i += 2) out.push(String(pairs[i]), String(pairs[i + 1]));
  };

  const draw = (contour: Contour, layer: LayerName, widthMm: number) => {
    const vertices = verticesOf(contour, options.straight ?? false);
    if (vertices.length < 2) return;
    put(0, 'POLYLINE', 8, layer, 66, 1, 70, contour.closed ? 1 : 0, 10, 0, 20, 0, 30, 0, 40, n(widthMm), 41, n(widthMm));
    for (const v of vertices) put(0, 'VERTEX', 8, layer, 10, n(v.x), 20, n(flip(v.y)), 30, 0, 42, n(v.bulge));
    put(0, 'SEQEND', 8, layer);
  };
  const layerOf = (node: ShapeNode): LayerName => {
    if ((node.fill ?? node.stroke?.color) === scene.background) return 'LIGHT';
    const kind = kinds.get(node.id);
    return kind === 'zone' ? 'AREAS' : kind === 'marker' ? 'MARKERS' : 'TRACK';
  };

  put(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$EXTMIN', 10, 0, 20, 0, 30, 0,
    9, '$EXTMAX', 10, n(scene.widthMm), 20, n(scene.heightMm), 30, 0, 0, 'ENDSEC');
  put(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, LAYERS.length);
  for (const layer of LAYERS) put(0, 'LAYER', 2, layer, 70, 0, 62, 7, 6, 'CONTINUOUS');
  put(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');

  const [w, h] = [scene.widthMm, scene.heightMm];
  const corners = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  draw({ closed: true, segs: corners.map((a, i) => ({ kind: 'line', a, b: corners[(i + 1) % 4] })) }, 'BOARD', 0);
  for (const node of scene.nodes) {
    if (node.kind === 'shape') {
      for (const c of node.contours) draw(c, layerOf(node), node.stroke?.widthMm ?? 0);
    } else if (node.kind === 'clip') {
      const outline = flattenSegments(node.outline.segs);
      for (const child of node.children) {
        for (const c of child.contours) for (const part of partsInside(c, outline)) draw(part, 'LIGHT', child.stroke?.widthMm ?? 0);
      }
    } else if (node.kind === 'text') {
      node.text.split('\n').forEach((text, i) => {
        const a = (node.rotation * Math.PI) / 180;
        const down = i * node.sizeMm * LINE_HEIGHT;
        const [x, y] = [node.x - Math.sin(a) * down, node.y + Math.cos(a) * down];
        // Some programs ignore the alignment and begin the text at the first point, so that one is the true beginning.
        const back = lineWidth(text, node.sizeMm, node.bold) * (node.align === 'start' ? 0 : node.align === 'middle' ? 0.5 : 1);
        put(0, 'TEXT', 8, 'TEXT', 10, n(x - Math.cos(a) * back), 20, n(flip(y - Math.sin(a) * back)), 30, 0, 40, n(node.sizeMm * 0.72),
          1, ascii(text), 50, n(-node.rotation),
          72, node.align === 'start' ? 0 : node.align === 'middle' ? 1 : 2, 11, n(x), 21, n(flip(y)), 31, 0);
      });
    }
  }
  put(0, 'ENDSEC', 0, 'EOF');
  return `${out.join('\r\n')}\r\n`;
}
