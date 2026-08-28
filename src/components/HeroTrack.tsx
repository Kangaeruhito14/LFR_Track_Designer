/**
 * HeroTrack — the homepage hero, drawn from real geometry.
 *
 * Every coordinate here comes from `src/lib/track-geometry.ts`: the circuit is
 * composed from straights and tangent-continuous fillets, then measured. The
 * length, the minimum radius, the corner count and the crossing count printed
 * under the drawing are the values the geometry reports — they cannot disagree
 * with the picture, because they are computed from it.
 *
 * That is the whole point. The previous hero assets were raster images of
 * "engineering drawings" whose axes counted 0→700→0 and whose grid contradicted
 * its own labels. On a product that sells precision, a visual a robotics person
 * can falsify in three seconds is worse than no visual at all.
 *
 * Motion, in order: the line draws itself, the callouts fade in, then a robot
 * runs the circuit — a line follower following the line. All of it collapses to
 * the finished still frame under `prefers-reduced-motion`.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  competitionCircuit,
  degrees,
  formatMeters,
  pointAtDistance,
  type Circuit,
} from '../lib/track-geometry';

const DRAW_MS = 2600;
const MARKER_DELAY_MS = 2050;
const LAP_MS = 11000;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function HeroTrack() {
  const circuit: Circuit = useMemo(() => competitionCircuit(), []);
  const pathRef = useRef<SVGPathElement | null>(null);
  const [reduced] = useState(prefersReducedMotion);
  const [showAnnotations, setShowAnnotations] = useState(reduced);
  const [robot, setRobot] = useState<{ x: number; y: number; heading: number } | null>(null);

  const { arena } = circuit;
  const pad = 60;
  const viewBox = `${-pad} ${-pad} ${arena.width + pad * 2} ${arena.height + pad * 2}`;

  // ── the line draws itself ────────────────────────────────────────────────
  useEffect(() => {
    const el = pathRef.current;
    if (!el) return;
    if (reduced) {
      el.style.strokeDasharray = 'none';
      el.style.strokeDashoffset = '0';
      return;
    }
    const len = el.getTotalLength();
    el.style.strokeDasharray = String(len);
    el.style.strokeDashoffset = String(len);
    el.style.transition = `stroke-dashoffset ${DRAW_MS}ms cubic-bezier(.35,.05,.2,1)`;
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.style.strokeDashoffset = '0';
      });
    });
    const t = window.setTimeout(() => setShowAnnotations(true), MARKER_DELAY_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [reduced]);

  // ── then a robot runs the circuit ────────────────────────────────────────
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now + DRAW_MS;
      if (now >= start) {
        const s = (((now - start) % LAP_MS) / LAP_MS) * circuit.length;
        const m = pointAtDistance(circuit.points, s);
        setRobot({ x: m.point.x, y: m.point.y, heading: m.heading });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [circuit, reduced]);

  const gridLines = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = [];
    const step = 50;
    for (let x = 0; x <= arena.width; x += step) {
      lines.push({ x1: x, y1: 0, x2: x, y2: arena.height, major: x % 200 === 0 });
    }
    for (let y = 0; y <= arena.height; y += step) {
      lines.push({ x1: 0, y1: y, x2: arena.width, y2: y, major: y % 200 === 0 });
    }
    return lines;
  }, [arena.width, arena.height]);

  const { start, finish } = circuit.markers;
  const hairpin = circuit.corners.find((c) => c.id === 'hairpin-a') ?? circuit.corners[0];
  const sweep = circuit.corners.find((c) => c.id === 'sweep-90') ?? circuit.corners[1];
  const crossing = circuit.crossings[0];

  return (
    <figure className="tf-hero">
      <svg
        viewBox={viewBox}
        role="img"
        aria-label={`A ${formatMeters(circuit.length)} closed line-follower circuit inside a ${arena.width} by ${arena.height} millimetre arena, with ${circuit.corners.length} corners, a minimum radius of ${Math.round(circuit.minRadius)} millimetres and ${circuit.crossings.length} crossing.`}
      >
        {/* arena floor */}
        <rect x={0} y={0} width={arena.width} height={arena.height} className="tf-mat" rx={8} />

        {/* grid, in the SAME coordinate space as the track */}
        <g aria-hidden="true">
          {gridLines.map((l, i) => (
            <line
              key={i}
              x1={l.x1}
              y1={l.y1}
              x2={l.x2}
              y2={l.y2}
              className={l.major ? 'tf-grid-major' : 'tf-grid'}
            />
          ))}
        </g>

        {/* the painted track: centreline stroked at the real track width */}
        <path ref={pathRef} d={circuit.d} className="tf-track" strokeWidth={circuit.trackWidth} />

        <g className={`tf-annotations${showAnnotations ? ' is-in' : ''}`} aria-hidden="true">
          {/* start / finish gates, drawn across the line */}
          <Gate marker={start} label="START" className="tf-start" width={circuit.trackWidth} />
          <Gate marker={finish} label="FINISH" className="tf-finish" width={circuit.trackWidth} />

          {/* radius callouts — the numbers a competitor actually reads */}
          <RadiusCallout corner={hairpin} arena={arena} />
          <RadiusCallout corner={sweep} arena={arena} />

          {/* the crossing the circuit genuinely contains */}
          {crossing && (
            <>
              <circle cx={crossing.x} cy={crossing.y} r={26} className="tf-crossing" />
              <line
                x1={crossing.x}
                y1={crossing.y}
                x2={crossing.x - 120}
                y2={crossing.y - 96}
                className="tf-lead"
              />
              <text x={crossing.x - 128} y={crossing.y - 104} textAnchor="end" className="tf-dim-text">
                CROSSING
              </text>
            </>
          )}

          {/* arena dimension, bottom edge */}
          <g className="tf-dim">
            <line x1={0} y1={arena.height + 34} x2={arena.width} y2={arena.height + 34} />
            <line x1={0} y1={arena.height + 24} x2={0} y2={arena.height + 44} />
            <line x1={arena.width} y1={arena.height + 24} x2={arena.width} y2={arena.height + 44} />
          </g>
          <text
            x={arena.width / 2}
            y={arena.height + 26}
            textAnchor="middle"
            className="tf-dim-text"
          >
            {arena.width} mm
          </text>
        </g>

        {/* the line follower, following the line */}
        {robot && (
          <g
            transform={`translate(${robot.x} ${robot.y}) rotate(${degrees(robot.heading)})`}
            aria-hidden="true"
          >
            <rect x={-26} y={-17} width={52} height={34} rx={7} className="tf-robot" />
            <circle cx={17} cy={0} r={4} className="tf-robot-eye" />
          </g>
        )}
      </svg>

      <figcaption className="tf-hero-caption">
        <Stat label="Arena" value={`${arena.width} × ${arena.height} mm`} />
        <Stat label="Path" value={formatMeters(circuit.length)} />
        <Stat label="Track width" value={`${circuit.trackWidth} mm`} />
        <Stat label="Min radius" value={`${Math.round(circuit.minRadius)} mm`} />
        <Stat label="Corners" value={String(circuit.corners.length)} />
        <Stat label="Crossings" value={String(circuit.crossings.length)} />
      </figcaption>
    </figure>
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="tf-stat">
      <span className="tf-stat-k">{label}</span>
      <span className="tf-stat-v">{value}</span>
    </div>
  );
}

function Gate({
  marker,
  label,
  className,
  width,
}: {
  marker: { point: { x: number; y: number }; heading: number };
  label: string;
  className: string;
  width: number;
}) {
  const half = width * 1.6;
  const deg = degrees(marker.heading);
  return (
    <g transform={`translate(${marker.point.x} ${marker.point.y}) rotate(${deg})`}>
      <rect x={-5} y={-half} width={10} height={half * 2} className={className} rx={2} />
      <text x={0} y={-half - 16} textAnchor="middle" className={`${className}-text`} transform={`rotate(${-deg})`}>
        {label}
      </text>
    </g>
  );
}

/**
 * A radius callout drawn the way a drafter would: a leader from the arc centre
 * out to the arc, with the dimension text on it.
 *
 * The label is nudged toward the arena centre so a corner sitting near an edge
 * does not push its own text outside the mat and get clipped.
 */
function RadiusCallout({
  corner,
  arena,
}: {
  corner: { center: { x: number; y: number }; radius: number; startAngle: number; endAngle: number };
  arena: { width: number; height: number };
}) {
  const mid = (corner.startAngle + corner.endAngle) / 2;
  const x2 = corner.center.x + Math.cos(mid) * corner.radius;
  const y2 = corner.center.y + Math.sin(mid) * corner.radius;

  // Drafting convention: the dimension sits on its own leader, halfway out.
  // Clamped to the mat so a corner near an edge cannot push its text off it.
  const reach = corner.radius * 0.52;
  const pad = 46;
  const tx = clamp(corner.center.x + Math.cos(mid) * reach, pad, arena.width - pad);
  const ty = clamp(corner.center.y + Math.sin(mid) * reach, pad, arena.height - pad);

  return (
    <g className="tf-dim">
      <line x1={corner.center.x} y1={corner.center.y} x2={x2} y2={y2} />
      <circle cx={corner.center.x} cy={corner.center.y} r={4} className="tf-dim-dot" />
      <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" className="tf-dim-text">
        R {Math.round(corner.radius)}
      </text>
    </g>
  );
}
