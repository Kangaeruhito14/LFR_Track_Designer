/** Everything drawn on top of the track: selection, grips, guides, problems, route and robot. None of it prints. */
import { memo, useMemo } from 'react';
import { freeEnds } from '@/core/editing/ends';
import type { TrackDocument } from '@/core/document/types';
import * as B from '@/core/geometry/bounds';
import { type Vec } from '@/core/geometry/vec';
import { type StudioState, shownDoc, useDoc, useStudio } from '../state/store';
import { gripsOf } from '../tools/handles';
import { type PointGrip, editedShape, pointGrips, shapeOf } from '../tools/points';
import { Findings } from './Findings';
import { Robot, Route, Speeds } from './Drive';
import { outlineOf } from './outline';
import { type View, toScreen } from './view';

// ── Selection ─────────────────────────────────────────────────────────────

/** Path data in millimetres, drawn with lines that keep their width on screen. */
export function World({ view, children }: { view: View; children: React.ReactNode }) {
  return <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>{children}</g>;
}

const Outlines = memo(function Outlines({ doc, ids, className }: { doc: TrackDocument; ids: ReadonlySet<string>; className: string }) {
  const d = doc.elements.filter((e) => ids.has(e.id)).map((e) => outlineOf(doc, e)).join('');
  if (!d) return null;
  return <><path d={d} className="outline-halo" /><path d={d} className={className} /></>;
});

function Selection({ view }: { view: View }) {
  const doc = useDoc();
  const selection = useStudio((s) => s.selection);
  const tool = useStudio((s) => s.tool);
  const hovered = useStudio((s) => (s.hovered && !s.selection.has(s.hovered) ? s.hovered : null));
  const under = useMemo(() => new Set(hovered ? [hovered] : []), [hovered]);
  const grips = tool === 'select' ? gripsOf(doc, selection, view.scale) : null;
  const a = grips && toScreen(view, { x: grips.box.minX, y: grips.box.minY });
  const b = grips && toScreen(view, { x: grips.box.maxX, y: grips.box.maxY });
  const turning = grips?.handles.find((h) => h.kind === 'rotate');
  return (
    <>
      <World view={view}>
        <Outlines doc={doc} ids={under} className="outline outline-hover" />
        <Outlines doc={doc} ids={selection} className="outline" />
      </World>
      {a && b && <rect className="selection-box" x={a.x} y={a.y} width={Math.max(b.x - a.x, 1)} height={Math.max(b.y - a.y, 1)} />}
      {turning && a && <line className="grip-stem" x1={toScreen(view, turning.at).x} x2={toScreen(view, turning.at).x} y1={toScreen(view, turning.at).y} y2={a.y} />}
      {grips?.handles.map((h, i) => {
        const p = toScreen(view, h.at);
        return h.kind === 'scale' ? <rect key={i} className="grip" x={p.x - 4} y={p.y - 4} width={8} height={8} />
          : <circle key={i} className={`grip${h.kind === 'span' || h.kind === 'measure' ? ' grip-strong' : ''}`} cx={p.x} cy={p.y} r={h.kind === 'rotate' ? 5 : 5.5} />;
      })}
    </>
  );
}

// ── Points of one line ────────────────────────────────────────────────────

function Point({ grip, at, view }: { grip: PointGrip; at: Vec; view: View }) {
  switch (grip.kind) {
    case 'node':
      return grip.smooth ? <circle className={`node${grip.chosen ? ' is-on' : ''}`} cx={at.x} cy={at.y} r={4.5} />
        : <rect className={`node${grip.chosen ? ' is-on' : ''}`} x={at.x - 4} y={at.y - 4} width={8} height={8} />;
    case 'handle': {
      const from = toScreen(view, grip.from);
      return <><line className="handle-arm" x1={from.x} y1={from.y} x2={at.x} y2={at.y} /><circle className="handle" cx={at.x} cy={at.y} r={4} /></>;
    }
    case 'radius':
      return <circle className="corner-dot" cx={at.x} cy={at.y} r={4.5} />;
    case 'bend':
      return <path className={`bend-dot${grip.bent ? ' is-on' : ''}`} d={`M${at.x} ${at.y - 5}l5 5-5 5-5-5z`} />;
  }
}

function Points({ view }: { view: View }) {
  const element = useStudio((s) => (s.tool === 'points' ? editedShape(s) : null));
  const nodes = useStudio((s) => s.nodes);
  if (!element) return null;
  const grips = pointGrips(shapeOf(element), nodes, view.scale);
  return <>{grips.map((g, i) => <Point key={i} grip={g} at={toScreen(view, g.at)} view={view} />)}</>;
}

/** Shows where the next piece can be attached, while something is being drawn or placed. */
function OpenEnds({ view }: { view: View }) {
  const doc = useStudio((s) => s.history.present);
  const wanted = useStudio((s: StudioState) => s.tool === 'pen' || s.tool === 'connect' || (s.tool === 'place' && s.item?.type === 'component'));
  if (!wanted) return null;
  return <>{freeEnds(doc).map((e) => {
    const p = toScreen(view, e.point);
    return <circle key={`${e.pathId}-${e.end}`} className="open-end" cx={p.x} cy={p.y} r={6} />;
  })}</>;
}

// ── Guides, snapping, measuring ───────────────────────────────────────────

function Guides({ view }: { view: View }) {
  const guides = useStudio((s) => shownDoc(s).guides);
  const size = useStudio((s) => s.size);
  return <>{guides.map((g) => {
    const at = g.axis === 'x' ? view.x + g.at * view.scale : view.y + g.at * view.scale;
    return g.axis === 'x' ? <line key={g.id} className="guide" x1={at} x2={at} y1={0} y2={size.h} /> : <line key={g.id} className="guide" y1={at} y2={at} x1={0} x2={size.w} />;
  })}</>;
}

function Temporary({ view }: { view: View }) {
  const o = useStudio((s) => s.overlay);
  const size = useStudio((s) => s.size);
  const box = o.box && !B.isEmpty(o.box) ? { a: toScreen(view, { x: o.box.minX, y: o.box.minY }), b: toScreen(view, { x: o.box.maxX, y: o.box.maxY }) } : null;
  const snap = o.snap && toScreen(view, o.snap.point);
  return (
    <>
      {o.guides?.map((g, i) => {
        const from = toScreen(view, g.from);
        const at = g.axis === 'x' ? view.x + g.at * view.scale : view.y + g.at * view.scale;
        return (
          <g key={i} className="snap-line">
            {g.axis === 'x' ? <line x1={at} x2={at} y1={0} y2={size.h} /> : <line y1={at} y2={at} x1={0} x2={size.w} />}
            <circle cx={from.x} cy={from.y} r={2.5} />
          </g>
        );
      })}
      {o.rays?.map((r, i) => {
        const [a, b] = [toScreen(view, r.a), toScreen(view, r.b)];
        return <g key={i} className="ray"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} /><circle cx={a.x} cy={a.y} r={3} /><circle cx={b.x} cy={b.y} r={3} /></g>;
      })}
      {box && <rect className="marquee" x={box.a.x} y={box.a.y} width={box.b.x - box.a.x} height={box.b.y - box.a.y} />}
      {snap && (o.snap!.kind === 'end' ? <circle className="snap snap-end" cx={snap.x} cy={snap.y} r={8} />
        : <path className="snap" d={`M${snap.x - 5} ${snap.y - 5}l10 10M${snap.x + 5} ${snap.y - 5}l-10 10`} />)}
    </>
  );
}

/** The numbers beside the pointer. */
export function Readout() {
  const view = useStudio((s) => s.view);
  const size = useStudio((s) => s.size);
  const { readout, refused } = useStudio((s) => s.overlay);
  const pointer = useStudio((s) => s.pointer);
  const world = readout?.at ?? (refused ? pointer : null);
  if (!world) return null;
  const p = toScreen(view, world);
  const flip = p.x > size.w - 170;
  return (
    <div className={`readout${refused ? ' readout-no' : ''}`} style={{ transform: `translate(${Math.round(p.x) + (flip ? -16 : 16)}px, ${Math.round(Math.min(p.y + 18, size.h - 60))}px)${flip ? ' translateX(-100%)' : ''}` }}>
      {(refused ? [refused] : readout!.lines).map((line, i) => <span key={i}>{line}</span>)}
    </div>
  );
}

export const Overlay = memo(function Overlay() {
  const view = useStudio((s) => s.view);
  return (
    <g className="overlay">
      <Guides view={view} />
      <Speeds view={view} />
      <Route view={view} />
      <Findings view={view} />
      <Selection view={view} />
      <OpenEnds view={view} />
      <Points view={view} />
      <Temporary view={view} />
      <Robot view={view} />
    </g>
  );
});
