/**
 * Generate real geometry for the six shipped templates.
 *
 * All six were published with `design_json.objects = []` — the site advertised
 * templates and handed you an empty canvas, which is what §4 and §148 forbid.
 *
 * Each track here is built to the size, line width and challenges its own
 * database row already declares, so the metadata and the drawing agree. Every
 * one is then run through the editor's real validator before it is allowed
 * out of this script.
 */
import {
  samplePath, serpentine, spiral, pt,
  validateTrack,
} from '../.tmp/track-kernel.mjs';

const LINE = 20;
const INK = '#111827';

// ── Fabric object emitters ────────────────────────────────────────────────

function boundsOf(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/** A centreline. Coordinates are absolute millimetres; left/top match the
 *  bounding box, which is how Fabric places a Path and how track-model reads
 *  one back. */
function pathObject(points, { closed = false, name = 'Track centreline', data = null } = {}) {
  const b = boundsOf(points);
  const cmds = points.map((p, i) => [i === 0 ? 'M' : 'L', Number(p.x.toFixed(2)), Number(p.y.toFixed(2))]);
  if (closed) cmds.push(['z']);
  return {
    type: 'path', version: '6.9.1',
    left: Number(b.minX.toFixed(2)), top: Number(b.minY.toFixed(2)),
    width: Number(b.w.toFixed(2)), height: Number(b.h.toFixed(2)),
    scaleX: 1, scaleY: 1, angle: 0,
    fill: null, stroke: INK, strokeWidth: LINE,
    strokeLineCap: 'round', strokeLineJoin: 'round',
    originX: 'left', originY: 'top',
    selectable: true, evented: true,
    name, path: cmds, ...(data ? { data } : {}),
  };
}

/** A gate drawn across the line, rotated to the direction of travel. */
function markerObject(point, headingRad, kind) {
  const w = 14, h = LINE * 3.2;
  const fill = kind === 'start' ? '#22C55E' : '#EF4444';
  return {
    type: 'rect', version: '6.9.1',
    left: Number((point.x - w / 2).toFixed(2)), top: Number((point.y - h / 2).toFixed(2)),
    width: w, height: h, scaleX: 1, scaleY: 1,
    angle: Number(((headingRad * 180) / Math.PI).toFixed(2)),
    fill, stroke: fill, strokeWidth: 0, rx: 2, ry: 2,
    originX: 'left', originY: 'top',
    name: kind === 'start' ? 'Start Zone' : 'Finish Zone',
    data: { type: 'marker', markerType: kind, width: w, height: h },
  };
}

function checkpointObject(point, label) {
  const r = 26;
  return {
    type: 'circle', version: '6.9.1',
    left: Number((point.x - r).toFixed(2)), top: Number((point.y - r).toFixed(2)),
    radius: r, scaleX: 1, scaleY: 1, angle: 0,
    fill: 'transparent', stroke: '#A855F7', strokeWidth: 5,
    originX: 'left', originY: 'top',
    name: `Checkpoint ${label}`,
    data: { type: 'checkpoint', label, width: r * 2 },
  };
}

function junctionObject(point, kind) {
  const s = 90;
  return {
    type: 'rect', version: '6.9.1',
    left: Number((point.x - s / 2).toFixed(2)), top: Number((point.y - s / 2).toFixed(2)),
    width: s, height: s, scaleX: 1, scaleY: 1, angle: 0,
    fill: 'transparent', stroke: '#6366F1', strokeWidth: 4, rx: 6, ry: 6,
    originX: 'left', originY: 'top',
    name: `${kind.toUpperCase()} junction`,
    data: { type: 'junction', junctionType: kind, size: s },
  };
}

/** Heading along a polyline at a given index. */
const headingAt = (pts, i) => {
  const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
  return Math.atan2(b.y - a.y, b.x - a.x);
};

// ── shape helpers ─────────────────────────────────────────────────────────

/** A stadium oval: two straights joined by semicircular ends. */
function oval(cx, cy, halfW, halfH, steps = 64) {
  const r = halfH;
  const straight = Math.max(0, halfW - r);
  const pts = [];
  pts.push({ x: cx - straight, y: cy - r });
  pts.push({ x: cx + straight, y: cy - r });
  for (let i = 1; i < steps; i++) {                       // right end
    const a = -Math.PI / 2 + (Math.PI * i) / steps;
    pts.push({ x: cx + straight + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  pts.push({ x: cx + straight, y: cy + r });
  pts.push({ x: cx - straight, y: cy + r });
  for (let i = 1; i < steps; i++) {                       // left end
    const a = Math.PI / 2 + (Math.PI * i) / steps;
    pts.push({ x: cx - straight + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  pts.push({ x: cx - straight, y: cy - r });
  return pts;
}

/** A rounded rectangle, so a circuit can have a chosen corner radius rather
 *  than semicircular ends. */
function roundedRect(cx, cy, halfW, halfH, r, steps = 40) {
  const L = cx - halfW, R = cx + halfW, T = cy - halfH, B = cy + halfH;
  r = Math.min(r, halfW, halfH);
  const pts = [];
  const corner = (ccx, ccy, a0, a1) => {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push({ x: ccx + Math.cos(a) * r, y: ccy + Math.sin(a) * r });
    }
  };
  pts.push({ x: L + r, y: T });
  pts.push({ x: R - r, y: T });
  corner(R - r, T + r, -Math.PI / 2, 0);
  pts.push({ x: R, y: B - r });
  corner(R - r, B - r, 0, Math.PI / 2);
  pts.push({ x: L + r, y: B });
  corner(L + r, B - r, Math.PI / 2, Math.PI);
  pts.push({ x: L, y: T + r });
  corner(L + r, T + r, Math.PI, Math.PI * 1.5);
  pts.push({ x: L + r, y: T });
  return pts;
}

/** Cut a physical break out of a closed path, returning the two open runs and
 *  the midpoint of the break. A gap the robot has to cross is a real absence of
 *  line, not a decoration laid on top of one. */
function cutGap(points, atFraction, gapMm) {
  const n = points.length;
  const idx = Math.round(n * atFraction);
  let removed = 0, hi = idx;
  while (hi < n - 1 && removed < gapMm) {
    removed += Math.hypot(points[hi + 1].x - points[hi].x, points[hi + 1].y - points[hi].y);
    hi++;
  }
  const before = points.slice(0, idx + 1);
  const after = points.slice(hi);
  const mid = { x: (points[idx].x + points[hi].x) / 2, y: (points[idx].y + points[hi].y) / 2 };
  return { runs: [after.concat(before)], mid, actualMm: removed };
}

function gapObject(point, widthMm) {
  const w = widthMm, h = LINE * 3;
  return {
    type: 'rect', version: '6.9.1',
    left: Number((point.x - w / 2).toFixed(2)), top: Number((point.y - h / 2).toFixed(2)),
    width: w, height: h, scaleX: 1, scaleY: 1, angle: 0,
    fill: 'transparent', stroke: '#EAB308', strokeWidth: 3, strokeDashArray: [8, 6],
    originX: 'left', originY: 'top',
    name: `Gap ${Math.round(widthMm)} mm`,
    data: { type: 'gap', gapWidth: widthMm },
  };
}

function bridgeObject(point, headingRad) {
  const w = 260, h = LINE * 4;
  return {
    type: 'rect', version: '6.9.1',
    left: Number((point.x - w / 2).toFixed(2)), top: Number((point.y - h / 2).toFixed(2)),
    width: w, height: h, scaleX: 1, scaleY: 1,
    angle: Number(((headingRad * 180) / Math.PI).toFixed(2)),
    fill: 'transparent', stroke: '#6366F1', strokeWidth: 4, rx: 8, ry: 8,
    originX: 'left', originY: 'top',
    name: 'Bridge',
    data: { type: 'bridge' },
  };
}

/** A lemniscate — a true figure eight, crossing itself exactly once. */
function figureEight(cx, cy, halfW, halfH, steps = 400) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const d = 1 + Math.sin(t) ** 2;
    pts.push({ x: cx + (halfW * Math.cos(t)) / d, y: cy + (halfH * Math.sin(t) * Math.cos(t)) / d });
  }
  return pts;
}

// ── the six templates ─────────────────────────────────────────────────────

const TEMPLATES = {
  'simple-loop': () => {
    const A = { w: 2000, h: 1000 };
    const pts = oval(A.w / 2, A.h / 2, A.w / 2 - 180, A.h / 2 - 180);
    const objects = [pathObject(pts, { closed: true, name: 'Oval circuit' })];
    objects.push(markerObject(pts[0], headingAt(pts, 0), 'start'));
    const fi = Math.round(pts.length * 0.5);
    objects.push(markerObject(pts[fi], headingAt(pts, fi), 'finish'));
    return { arena: A, objects, note: 'stadium oval, 320 mm ends' };
  },

  'figure-eight': () => {
    const A = { w: 3000, h: 2000 };
    const pts = figureEight(A.w / 2, A.h / 2, A.w / 2 - 220, A.h - 360);
    const objects = [pathObject(pts, { closed: true, name: 'Figure-eight circuit' })];
    // The crossing is the point of this template, so it is declared rather
    // than left for the validator to flag as an accident.
    objects.push(junctionObject({ x: A.w / 2, y: A.h / 2 }, 'x'));
    objects.push(markerObject(pts[0], headingAt(pts, 0), 'start'));
    const fi = Math.round(pts.length * 0.5);
    objects.push(markerObject(pts[fi], headingAt(pts, fi), 'finish'));
    return { arena: A, objects, note: 'lemniscate with a declared X crossing' };
  },

  's-curve-sprint': () => {
    const A = { w: 4000, h: 2000 };
    const p = serpentine(pt(300, A.h / 2), { bends: 6, pitchMm: 560, amplitudeMm: 330, tension: 0.6 });
    const pts = samplePath(p, { resolutionMm: 6 });
    const objects = [pathObject(pts, { name: 'S-curve sprint' })];
    objects.push(markerObject(pts[0], headingAt(pts, 0), 'start'));
    objects.push(markerObject(pts.at(-1), headingAt(pts, pts.length - 1), 'finish'));
    return { arena: A, objects, note: 'open sprint, six alternating bends' };
  },

  'junction-maze': () => {
    const A = { w: 4000, h: 3000 };
    // 320 mm corners rather than 1000 mm semicircular ends: an intermediate
    // track should ask something of the follower.
    const pts = roundedRect(A.w / 2, A.h / 2, A.w / 2 - 420, A.h / 2 - 420, 320);
    const objects = [pathObject(pts, { closed: true, name: 'Main circuit' })];

    const branches = [
      { at: { x: A.w / 2, y: 420 },            to: { x: A.w / 2, y: 420 + 620 },        kind: 't', name: 'T branch' },
      { at: { x: A.w / 2, y: A.h - 420 },      to: { x: A.w / 2 - 430, y: A.h - 420 - 480 }, kind: 'y', name: 'Y branch' },
      { at: { x: 420, y: A.h / 2 },            to: { x: 420 + 560, y: A.h / 2 },        kind: 't', name: 'Second T branch' },
    ];
    for (const b of branches) {
      objects.push(pathObject([b.at, b.to], { name: b.name }));
      objects.push(junctionObject(b.at, b.kind));
    }
    objects.push(markerObject(pts[0], headingAt(pts, 0), 'start'));
    const fi = Math.round(pts.length * 0.5);
    objects.push(markerObject(pts[fi], headingAt(pts, fi), 'finish'));
    objects.push(checkpointObject({ x: A.w - 420, y: A.h / 2 }, 'A'));
    return { arena: A, objects, note: '320 mm circuit with three T/Y decision points' };
  },

  'spiral-challenge': () => {
    const A = { w: 3000, h: 3000 };
    const c = { x: A.w / 2, y: A.h / 2 };
    // The row calls this advanced and lists "precision". A 260 mm inner radius
    // is not precise, so the spiral closes to 80 mm — deliberately inside the
    // 100 mm guideline. The validator warning that most followers will cut it
    // is the template's challenge, stated honestly rather than hidden.
    const inward = samplePath(
      spiral(c, { turns: 4, innerRadiusMm: 80, spacingMm: 230, resolution: 240 }),
      { resolutionMm: 5 },
    );
    const pts = inward.slice().reverse();
    const objects = [pathObject(pts, { name: 'Inward spiral' })];
    objects.push(markerObject(pts[0], headingAt(pts, 0), 'start'));
    objects.push(markerObject(pts.at(-1), headingAt(pts, pts.length - 1), 'finish'));
    objects.push(checkpointObject(pts[Math.round(pts.length * 0.55)], 'A'));
    return { arena: A, objects, note: '4 turns closing to an 80 mm inner radius' };
  },

  'competition-standard': () => {
    const A = { w: 6000, h: 6000 };
    // The row promises gaps, bridges, checkpoints and junctions. It previously
    // shipped a 2029 mm-radius oval with none of them, which would have made
    // its own metadata a lie.
    const outer = roundedRect(A.w / 2, A.h / 2, A.w / 2 - 700, A.h / 2 - 700, 300);

    // A real break in the line, not a badge laid over an unbroken one.
    const { runs, mid, actualMm } = cutGap(outer, 0.55, 180);
    const objects = [pathObject(runs[0], { name: 'Competition circuit' })];
    objects.push(gapObject(mid, actualMm));

    // A branch off the main line, and the junction that declares it.
    const tAt = { x: 700, y: A.h / 2 };
    objects.push(pathObject([tAt, { x: tAt.x + 900, y: tAt.y }], { name: 'Pit branch' }));
    objects.push(junctionObject(tAt, 't'));

    // An inner chord that crosses the circuit twice, carried over on a bridge.
    const chord = [
      { x: 700 + 300, y: A.h / 2 - 1400 },
      { x: A.w - 700 - 300, y: A.h / 2 + 1400 },
    ];
    objects.push(pathObject(chord, { name: 'Bridge link' }));
    objects.push(bridgeObject({ x: A.w / 2, y: A.h / 2 }, Math.atan2(chord[1].y - chord[0].y, chord[1].x - chord[0].x)));

    objects.push(checkpointObject({ x: A.w - 700, y: A.h / 2 - 900 }, 'A'));
    objects.push(checkpointObject({ x: A.w / 2, y: A.h - 700 }, 'B'));
    objects.push(markerObject(runs[0][0], headingAt(runs[0], 0), 'start'));
    const fi = Math.round(runs[0].length * 0.45);
    objects.push(markerObject(runs[0][fi], headingAt(runs[0], fi), 'finish'));
    return { arena: A, objects, note: '300 mm circuit with a 180 mm gap, a bridge link, a T junction and two checkpoints' };
  },
};

// ── preview renderer ──────────────────────────────────────────────────────

/**
 * Draw a template as an SVG thumbnail, from the same objects the editor loads.
 *
 * The shipped previews were AI-generated raster images at roughly 600 KB each,
 * and they showed tracks that do not exist: the spiral preview's Y axis counted
 * 0-700 and then back down 700-0, and its X axis printed "400" twice. Now that
 * the templates have real geometry, a preview drawn from anything other than
 * that geometry can only ever disagree with it.
 *
 * SVG rather than PNG: a few kilobytes instead of six hundred, sharp at any
 * size, and it cannot drift from the design because it is generated from it.
 */
function renderPreviewSVG(objects, arena) {
  const pad = 60;
  const parts = [];

  // A thumbnail is not a scale drawing. Cards render these about 150 px tall,
  // so on a 6 m arena a true-to-scale 20 mm line comes out at 0.49 px and the
  // Competition Standard circuit simply vanished, leaving only its arena border
  // and the bridge diagonal visible. Weights are therefore scaled to the arena
  // so every preview reads at the same visual thickness; the editor and the PDF
  // remain the places where the line width is literal.
  const k = (arena.h + pad * 2) / 150;
  const w = (px) => Math.max(1, px * k);

  for (const o of objects) {
    const d = o.data?.type;
    if (o.type === 'path') {
      const dAttr = o.path
        .map((c) => (c[0] === 'z' ? 'Z' : `${c[0]} ${c[1]} ${c[2]}`))
        .join(' ');
      parts.push(
        `<path d="${dAttr}" fill="none" stroke="#111827" stroke-width="${w(2.4).toFixed(1)}" ` +
        `stroke-linecap="round" stroke-linejoin="round"/>`,
      );
    } else if (d === 'marker') {
      const cx = o.left + o.width / 2, cy = o.top + o.height / 2;
      const mw = w(3), mh = w(11);
      parts.push(
        `<rect x="${(cx - mw / 2).toFixed(1)}" y="${(cy - mh / 2).toFixed(1)}" ` +
        `width="${mw.toFixed(1)}" height="${mh.toFixed(1)}" rx="${w(0.6).toFixed(1)}" ` +
        `fill="${o.fill}" transform="rotate(${o.angle} ${cx} ${cy})"/>`,
      );
    } else if (d === 'checkpoint') {
      parts.push(
        `<circle cx="${o.left + o.radius}" cy="${o.top + o.radius}" r="${w(5).toFixed(1)}" ` +
        `fill="none" stroke="#A855F7" stroke-width="${w(1.4).toFixed(1)}"/>`,
      );
    } else if (d === 'junction' || d === 'bridge' || d === 'gap') {
      const stroke = d === 'gap' ? '#EAB308' : '#6366F1';
      const cx = o.left + o.width / 2, cy = o.top + o.height / 2;
      const bw = Math.max(o.width, w(9)), bh = Math.max(o.height, w(9));
      const dash = d === 'gap' ? ` stroke-dasharray="${w(2).toFixed(1)} ${w(1.6).toFixed(1)}"` : '';
      parts.push(
        `<rect x="${(cx - bw / 2).toFixed(1)}" y="${(cy - bh / 2).toFixed(1)}" ` +
        `width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${w(1.5).toFixed(1)}" ` +
        `fill="none" stroke="${stroke}" stroke-width="${w(1.2).toFixed(1)}"${dash}` +
        `${o.angle ? ` transform="rotate(${o.angle} ${cx} ${cy})"` : ''}/>`,
      );
    }
  }

  const grid = [];
  const gridStep = Math.max(250, Math.round(arena.w / 12 / 250) * 250);
  for (let x = 0; x <= arena.w; x += gridStep) {
    grid.push(`<line x1="${x}" y1="0" x2="${x}" y2="${arena.h}"/>`);
  }
  for (let y = 0; y <= arena.h; y += gridStep) {
    grid.push(`<line x1="0" y1="${y}" x2="${arena.w}" y2="${y}"/>`);
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${arena.w + pad * 2} ${arena.h + pad * 2}" ` +
    `role="img" aria-label="Track preview">\n` +
    `  <rect x="0" y="0" width="${arena.w}" height="${arena.h}" fill="#ffffff" stroke="#e5e7eb" ` +
    `stroke-width="${w(1).toFixed(1)}" rx="${w(3).toFixed(1)}"/>\n` +
    `  <g stroke="#eef1f5" stroke-width="${w(0.7).toFixed(1)}">${grid.join('')}</g>\n` +
    `  ${parts.join('\n  ')}\n` +
    `</svg>\n`
  );
}

// ── build + validate ──────────────────────────────────────────────────────

const out = {};
for (const [slug, build] of Object.entries(TEMPLATES)) {
  const { arena, objects, note } = build();
  const design = { version: '6.9.1', objects, background: '#ffffff' };
  const v = validateTrack(design, {
    canvasWidth: arena.w, canvasHeight: arena.h, trackWidth: LINE,
  });
  out[slug] = { design, arena, validation: v, note };

  const errs = v.errors.map((e) => e.code);
  const warns = v.warnings.map((w) => w.code);
  console.log(
    `${slug.padEnd(22)} objs=${String(objects.length).padStart(2)} ` +
    `len=${v.stats.lengthLabel.padStart(8)} minR=${v.stats.minRadiusLabel.padStart(9)} ` +
    `turns=${String(v.stats.turns).padStart(2)} cross=${v.stats.crossings} ` +
    `score=${String(v.score).padStart(3)} ${v.band.padEnd(12)} ` +
    `${errs.length ? 'ERR:' + errs.join(',') : 'ok'}${warns.length ? ' WARN:' + warns.join(',') : ''}`,
  );
}
import fs from 'node:fs';
import path from 'node:path';

// Write the previews alongside, so the thumbnail and the track can never
// disagree — both come out of this run.
const previewDir = path.join(process.cwd(), 'public', 'images', 'templates');
fs.mkdirSync(previewDir, { recursive: true });
for (const [slug, t] of Object.entries(out)) {
  const svg = renderPreviewSVG(t.design.objects, t.arena);
  fs.writeFileSync(path.join(previewDir, `${slug}.svg`), svg);
  console.log(`  preview  ${slug}.svg  ${(svg.length / 1024).toFixed(1)} kB`);
}

const dest = path.join(process.cwd(), '.tmp', 'templates.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 1));
console.log(`\nwritten to ${path.relative(process.cwd(), dest)}`);

const failed = Object.entries(out).filter(([, t]) => t.validation.errors.length > 0);
if (failed.length) {
  console.error(`\n${failed.length} template(s) failed validation — not writing to the database.`);
  process.exit(1);
}
