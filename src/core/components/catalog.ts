/**
 * The component library.
 *
 * Each entry is a shape an organiser would ask for by name, with the numbers they would give. Every
 * open component starts at the origin and leaves along +x, so it can be hung on the end of a line.
 *
 * To add one: write an entry here. The library panel, the inspector, the previews and the tests all
 * read this list, so nothing else needs to change.
 */
import { type PathShape, mapShape, reversePath, resolvePath } from '../geometry/path';
import { type Vec, clamp, rotate, sub, toRad } from '../geometry/vec';
import { Turtle } from './turtle';

export type Params = Readonly<Record<string, number>>;

export interface ParamSpec {
  readonly key: string;
  readonly label: string;
  readonly unit: 'mm' | 'deg' | '%' | '';
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly initial: number;
}

export type ComponentGroup = 'sections' | 'junctions' | 'circuits';

export interface ComponentDef {
  readonly kind: string;
  readonly label: string;
  readonly group: ComponentGroup;
  /** One line that says what it tests or when to use it. */
  readonly about: string;
  readonly params: readonly ParamSpec[];
  readonly build: (p: Params) => PathShape[];
}

const mm = (key: string, label: string, initial: number, min = 0, max = 10000, step = 10): ParamSpec =>
  ({ key, label, unit: 'mm', min, max, step, initial });
const deg = (key: string, label: string, initial: number, min: number, max: number, step = 5): ParamSpec =>
  ({ key, label, unit: 'deg', min, max, step, initial });
const count = (key: string, label: string, initial: number, min: number, max: number): ParamSpec =>
  ({ key, label, unit: '', min, max, step: 1, initial });
const percent = (key: string, label: string, initial: number, min: number, max: number): ParamSpec =>
  ({ key, label, unit: '%', min, max, step: 5, initial });

const LEAD = mm('lead', 'Lead in and out', 100, 0, 5000);
const CORNER = mm('corner', 'Corner radius', 0, 0, 2000, 5);

/** Moves shapes so the first one starts at the origin heading along +x. */
function fromEntry(shapes: PathShape[]): PathShape[] {
  const path = resolvePath(shapes[0]);
  const first = path.pieces[0];
  if (!first) return shapes;
  const origin: Vec = shapes[0].nodes[0];
  const heading = first.seg.kind === 'arc'
    ? first.seg.start + Math.sign(first.seg.sweep) * (Math.PI / 2)
    : Math.atan2(first.seg.kind === 'line' ? first.seg.b.y - first.seg.a.y : first.seg.c1.y - first.seg.a.y,
        first.seg.kind === 'line' ? first.seg.b.x - first.seg.a.x : first.seg.c1.x - first.seg.a.x);
  return shapes.map((shape) => mapShape(shape, (p) => rotate(sub(p, origin), -heading)));
}

export const CATALOG: readonly ComponentDef[] = [
  // ── Sections: one line in, one line out ────────────────────────────────
  {
    kind: 'straight', label: 'Straight', group: 'sections', about: 'A straight run. Lets a fast robot show its top speed.',
    params: [mm('length', 'Length', 400, 1, 20000)],
    build: (p) => [new Turtle().forward(p.length).path()],
  },
  {
    kind: 'bend', label: 'Bend', group: 'sections', about: 'One bend with an exact radius.',
    params: [mm('radius', 'Radius', 150, 5, 5000, 5), deg('angle', 'Angle', 90, 1, 355)],
    build: (p) => [new Turtle().arc(p.radius, p.angle).path()],
  },
  {
    kind: 'uturn', label: 'U-turn', group: 'sections', about: 'Out and back. A small radius makes it a hairpin.',
    params: [mm('radius', 'Radius', 150, 5, 5000, 5), mm('lead', 'Leg length', 200, 0, 5000)],
    build: (p) => [new Turtle().forward(p.lead).arc(p.radius, 180).forward(p.lead).path()],
  },
  {
    kind: 'bulb', label: 'Bulb turn', group: 'sections', about: 'A turn that swells out before coming back beside itself.',
    params: [
      mm('radius', 'Bulb radius', 140, 20, 2000, 5), mm('neck', 'Distance between legs', 120, 10, 2000, 5),
      mm('shoulder', 'Shoulder radius', 100, 5, 2000, 5), mm('lead', 'Leg length', 150, 0, 5000),
    ],
    build: (p) => {
      const half = Math.min(p.neck / 2, p.radius * 0.999);
      const flare = (Math.acos((half + p.shoulder) / (p.radius + p.shoulder)) * 180) / Math.PI;
      return [
        new Turtle().forward(p.lead).arc(p.shoulder, -flare).arc(p.radius, 180 + 2 * flare)
          .arc(p.shoulder, -flare).forward(p.lead).path(),
      ];
    },
  },
  {
    kind: 'sbend', label: 'S-bend', group: 'sections', about: 'Shifts the line sideways with two opposite bends.',
    params: [mm('offset', 'Sideways shift', 200, 5, 5000), mm('radius', 'Radius', 150, 5, 5000, 5), LEAD],
    build: (p) => {
      const small = p.offset <= 2 * p.radius;
      const angle = small ? (Math.acos(1 - p.offset / (2 * p.radius)) * 180) / Math.PI : 90;
      return [
        new Turtle().forward(p.lead).arc(p.radius, angle).forward(small ? 0 : p.offset - 2 * p.radius)
          .arc(p.radius, -angle).forward(p.lead).path(),
      ];
    },
  },
  {
    kind: 'zigzag', label: 'Zigzag', group: 'sections',
    about: 'Sharp teeth, one after another. Lean at 100 % makes every second edge upright.',
    params: [
      count('teeth', 'Teeth', 4, 1, 40), mm('pitch', 'Tooth spacing', 160, 10, 3000), mm('height', 'Height', 220, 10, 5000),
      percent('lean', 'Lean', 0, -100, 100), CORNER, LEAD,
    ],
    build: (p) => {
      const rise = (1 + clamp(p.lean, -100, 100) / 100) / 2;
      const t = new Turtle().forward(p.lead).round(p.corner);
      let x = p.lead + (rise * p.pitch) / 2;
      for (let i = 0; i < Math.round(p.teeth); i++) {
        t.lineTo(x, -p.height / 2).round(p.corner);
        x += (1 - rise) * p.pitch;
        t.lineTo(x, p.height / 2).round(p.corner);
        x += rise * p.pitch;
      }
      const end = p.lead + Math.round(p.teeth) * p.pitch;
      t.lineTo(end, 0);
      if (p.lead > 0) t.round(p.corner).lineTo(end + p.lead, 0);
      return [t.path()];
    },
  },
  {
    kind: 'battlement', label: 'Square wave', group: 'sections', about: 'Right-angle corners in a row, like a castle wall.',
    params: [
      count('steps', 'Steps', 3, 1, 40), mm('pitch', 'Step spacing', 300, 20, 5000), mm('height', 'Height', 200, 10, 5000),
      CORNER, LEAD,
    ],
    build: (p) => {
      const t = new Turtle().forward(p.lead).round(p.corner);
      for (let i = 0; i < Math.round(p.steps); i++) {
        t.turn(-90).forward(p.height).round(p.corner).turn(90).forward(p.pitch / 2).round(p.corner)
          .turn(90).forward(p.height).round(p.corner).turn(-90);
        if (i < Math.round(p.steps) - 1) t.forward(p.pitch / 2).round(p.corner);
      }
      return [t.forward(p.lead).path()];
    },
  },
  {
    kind: 'humps', label: 'Humps', group: 'sections', about: 'Half circles standing on the line, with a sharp corner at each foot.',
    params: [count('count', 'Humps', 2, 1, 40), mm('radius', 'Radius', 90, 5, 2000, 5), mm('gap', 'Between humps', 0, 0, 2000), LEAD],
    build: (p) => {
      const t = new Turtle().forward(p.lead);
      for (let i = 0; i < Math.round(p.count); i++) {
        t.turn(-90).arc(p.radius, 180).turn(-90);
        if (i < Math.round(p.count) - 1) t.forward(p.gap);
      }
      return [t.forward(p.lead).path()];
    },
  },
  {
    kind: 'wave', label: 'Wave', group: 'sections', about: 'Smooth bends that swap sides. Good for tuning a controller.',
    params: [count('bends', 'Bends', 4, 1, 40), mm('radius', 'Radius', 110, 5, 3000, 5), deg('swing', 'Swing', 90, 10, 130), LEAD],
    build: (p) => {
      const t = new Turtle().forward(p.lead).arc(p.radius, -p.swing);
      let side = 1;
      for (let i = 0; i < Math.round(p.bends); i++, side = -side) t.arc(p.radius, side * 2 * p.swing);
      return [t.arc(p.radius, side * p.swing).forward(p.lead).path()];
    },
  },
  {
    kind: 'serpentine', label: 'Serpentine', group: 'sections', about: 'Long rows folded back on themselves. Packs length into a small mat.',
    params: [count('rows', 'Rows', 4, 2, 60), mm('length', 'Row length', 600, 10, 20000), mm('spacing', 'Row spacing', 200, 10, 3000)],
    build: (p) => {
      const t = new Turtle();
      for (let i = 0; i < Math.round(p.rows); i++) {
        t.forward(p.length);
        if (i < Math.round(p.rows) - 1) t.arc(p.spacing / 2, i % 2 === 0 ? 180 : -180);
      }
      return [t.path()];
    },
  },
  {
    kind: 'spiral', label: 'Spiral', group: 'sections', about: 'Winds in to the middle and out again between its own rings.',
    params: [count('halves', 'Half turns', 4, 1, 24), mm('spacing', 'Ring spacing', 110, 10, 2000, 5), LEAD],
    build: (p) => {
      // Half circles whose radius grows by one spacing leave a gap of two, and the way out fills it.
      const arm = new Turtle();
      for (let k = 0; k < Math.round(p.halves); k++) arm.arc(p.spacing * (k + 0.5), 180);
      const out = arm.forward(p.lead).path();
      const inward = reversePath(mapShape(out, (v) => ({ x: -v.x, y: -v.y })));
      const nodes = [...inward.nodes.slice(0, -1), ...out.nodes].map((node, i) => ({ ...node, id: `n${i}` }));
      return fromEntry([{ nodes, closed: false }]);
    },
  },
  {
    kind: 'pigtail', label: 'Loop over itself', group: 'sections', about: 'Three quarters of a circle that crosses its own entry at a right angle.',
    params: [mm('radius', 'Radius', 150, 10, 3000, 5), mm('lead', 'Beyond the crossing', 200, 10, 5000)],
    build: (p) => [new Turtle().forward(p.radius + p.lead).arc(p.radius, 270).forward(p.radius + p.lead).path()],
  },

  // ── Junctions: more than one line ──────────────────────────────────────
  {
    kind: 'cross', label: 'Crossing', group: 'junctions', about: 'Two lines that cross. A robot should go straight on.',
    params: [mm('length', 'Arm to arm', 600, 20, 10000), deg('angle', 'Crossing angle', 90, 15, 165)],
    build: (p) => {
      const h = p.length / 2;
      const a = toRad(p.angle);
      const start = { x: h - Math.cos(a) * h, y: -Math.sin(a) * h };
      return [new Turtle().forward(p.length).path(), new Turtle(start, p.angle).forward(p.length).path()];
    },
  },
  {
    kind: 'tee', label: 'T-junction', group: 'junctions', about: 'A side branch that meets the line.',
    params: [mm('length', 'Main line', 600, 20, 10000), mm('branch', 'Branch', 300, 10, 10000), deg('angle', 'Branch angle', 90, 15, 165)],
    build: (p) => [
      new Turtle().forward(p.length).path(),
      new Turtle({ x: p.length / 2, y: 0 }, p.angle).forward(p.branch).path(),
    ],
  },
  {
    kind: 'fork', label: 'Fork', group: 'junctions', about: 'One line becomes two. With a radius the branches peel away smoothly.',
    params: [
      mm('stem', 'Stem', 200, 10, 10000), mm('branch', 'Branches', 300, 10, 10000),
      deg('angle', 'Between branches', 60, 10, 175), mm('radius', 'Branch radius', 0, 0, 3000),
    ],
    build: (p) => [
      new Turtle().forward(p.stem).arc(p.radius, -p.angle / 2).forward(p.branch).path(),
      new Turtle({ x: p.stem, y: 0 }).arc(p.radius, p.angle / 2).forward(p.branch).path(),
    ],
  },
  {
    kind: 'diamond', label: 'Split diamond', group: 'junctions', about: 'The line splits, runs both ways round a diamond and joins again.',
    params: [mm('length', 'Length', 360, 20, 5000), mm('width', 'Width', 260, 20, 5000), CORNER, LEAD],
    build: (p) => {
      const a = p.lead;
      const m = a + p.length / 2;
      const b = a + p.length;
      return [
        new Turtle().lineTo(a, 0).lineTo(m, -p.width / 2).round(p.corner).lineTo(b, 0).lineTo(b + p.lead, 0).path(),
        new Turtle({ x: a, y: 0 }).lineTo(m, p.width / 2).round(p.corner).lineTo(b, 0).path(),
      ];
    },
  },
  {
    kind: 'ring', label: 'Split ring', group: 'junctions', about: 'A roundabout. Move the exit to make one side longer.',
    params: [mm('radius', 'Radius', 160, 10, 5000, 5), deg('exit', 'Exit, from straight on', 0, -150, 150), LEAD],
    build: (p) => [
      new Turtle().forward(p.lead).turn(-90).arc(p.radius, 180 + p.exit).turn(-90).forward(p.lead).path(),
      new Turtle({ x: p.lead, y: 0 }, 90).arc(p.radius, p.exit - 180).path(),
    ],
  },
  {
    kind: 'bypass', label: 'Bypass', group: 'junctions', about: 'A longer way round beside the short one.',
    params: [
      mm('length', 'Length', 800, 50, 10000), mm('offset', 'Offset', 200, 10, 5000), deg('angle', 'Split angle', 45, 20, 90),
      CORNER, LEAD,
    ],
    build: (p) => {
      const run = Math.min(p.offset / Math.tan(toRad(p.angle)), p.length * 0.49);
      return [
        new Turtle().forward(2 * p.lead + p.length).path(),
        new Turtle({ x: p.lead, y: 0 }).lineTo(p.lead + run, p.offset).round(p.corner)
          .lineTo(p.lead + p.length - run, p.offset).round(p.corner).lineTo(p.lead + p.length, 0).path(),
      ];
    },
  },
  {
    kind: 'stub', label: 'Dead end', group: 'junctions', about: 'A short branch that goes nowhere. A robot must ignore it or turn back.',
    params: [mm('length', 'Main line', 600, 20, 10000), mm('stub', 'Dead end', 150, 10, 5000), deg('angle', 'Angle', 60, 15, 165)],
    build: (p) => [
      new Turtle().forward(p.length).path(),
      new Turtle({ x: p.length / 2, y: 0 }, p.angle).forward(p.stub).path(),
    ],
  },
  {
    kind: 'grid', label: 'Grid', group: 'junctions', about: 'A field of right-angle junctions for maze and counting tasks.',
    params: [count('columns', 'Columns', 3, 1, 20), count('rows', 'Rows', 2, 1, 20), mm('cell', 'Cell size', 250, 20, 3000)],
    build: (p) => {
      const cols = Math.round(p.columns);
      const rows = Math.round(p.rows);
      const lines: PathShape[] = [];
      for (let r = 0; r <= rows; r++) lines.push(new Turtle({ x: 0, y: r * p.cell }).forward(cols * p.cell).path());
      for (let c = 0; c <= cols; c++) lines.push(new Turtle({ x: c * p.cell, y: 0 }, 90).forward(rows * p.cell).path());
      return lines;
    },
  },

  // ── Circuits: closed laps ──────────────────────────────────────────────
  {
    kind: 'oval', label: 'Oval', group: 'circuits', about: 'Two straights and two half circles. The classic first track.',
    params: [mm('length', 'Length', 1200, 50, 20000), mm('width', 'Width', 600, 20, 10000)],
    build: (p) => {
      const r = Math.min(p.width, p.length) / 2;
      const run = Math.max(0, p.length - 2 * r);
      return [new Turtle({ x: -run / 2, y: -r }).forward(run).arc(r, 180).forward(run).arc(r, 180).path(true)];
    },
  },
  {
    kind: 'circle', label: 'Circle', group: 'circuits', about: 'One constant radius. Useful for measuring grip.',
    params: [mm('radius', 'Radius', 300, 10, 5000, 5)],
    build: (p) => [new Turtle({ x: 0, y: -p.radius }).arc(p.radius, 180).arc(p.radius, 180).path(true)],
  },
  {
    kind: 'rounded', label: 'Rounded rectangle', group: 'circuits', about: 'Four equal corners with an exact radius.',
    params: [mm('length', 'Length', 1200, 50, 20000), mm('width', 'Width', 700, 50, 20000), mm('corner', 'Corner radius', 150, 0, 5000, 5)],
    build: (p) => [
      new Turtle({ x: -p.length / 2, y: -p.width / 2 }).round(p.corner).forward(p.length).round(p.corner)
        .turn(90).forward(p.width).round(p.corner).turn(90).forward(p.length).round(p.corner).path(true),
    ],
  },
  {
    kind: 'eight', label: 'Figure eight', group: 'circuits', about: 'Two loops and one crossing.',
    params: [mm('radius', 'Loop radius', 220, 10, 5000, 5), deg('angle', 'Crossing angle', 90, 30, 150)],
    build: (p) => {
      const b = p.angle / 2;
      const reach = p.radius / Math.tan(toRad(b));
      return [
        new Turtle({ x: 0, y: 0 }, -b).forward(reach).arc(p.radius, 180 + 2 * b).forward(2 * reach)
          .arc(p.radius, -(180 + 2 * b)).forward(reach).path(true),
      ];
    },
  },
  {
    kind: 'polygon', label: 'Polygon', group: 'circuits', about: 'Triangle, square, hexagon and so on, sharp or rounded.',
    params: [count('sides', 'Sides', 3, 3, 16), mm('radius', 'Centre to corner', 300, 10, 5000), CORNER],
    build: (p) => {
      const n = Math.round(p.sides);
      const at = (i: number) => ({ x: Math.sin((2 * Math.PI * i) / n) * p.radius, y: -Math.cos((2 * Math.PI * i) / n) * p.radius });
      const first = at(0);
      const t = new Turtle(first).round(p.corner);
      for (let i = 1; i < n; i++) t.lineTo(at(i).x, at(i).y).round(p.corner);
      return [t.path(true)];
    },
  },
];

const byKind = new Map(CATALOG.map((def) => [def.kind, def]));

export const componentDef = (kind: string): ComponentDef | undefined => byKind.get(kind);

export function initialParams(def: ComponentDef): Params {
  return Object.fromEntries(def.params.map((p) => [p.key, p.initial]));
}

/** Fills in missing parameters and brings the rest into range, so a component can always be built. */
export function cleanParams(def: ComponentDef, given: Params): Params {
  return Object.fromEntries(
    def.params.map((p) => {
      const value = given[p.key];
      return [p.key, Number.isFinite(value) ? clamp(value, p.min, p.max) : p.initial];
    }),
  );
}
