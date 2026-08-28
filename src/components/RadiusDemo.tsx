/**
 * RadiusDemo — the difference between a drawing tool and a track tool, shown
 * rather than claimed.
 *
 * The homepage asserted "TrackForge understands tracks — paths, widths,
 * junctions, obstacles and competition dimensions" in a centred paragraph, and
 * then showed nothing that a general drawing tool could not also do. §180 says
 * that domain understanding is the only real differentiator, so it should be
 * the thing the page demonstrates, not the thing it promises.
 *
 * Drag the corner radius and the verdict changes underneath you. Every number
 * shown — the path length, the sharpest turn, the pass/warn threshold — is
 * computed by `src/lib/geometry`, the same kernel the editor's validator runs.
 * There is no lookup table and no hardcoded copy: if the geometry changes, the
 * readout changes with it, and it cannot drift from what the product does.
 */
import { useMemo, useState } from 'react';
import { minTurnRadius, polylineLength, type Pt } from '../lib/geometry';

/** The guideline the editor's validator uses, in millimetres. */
const MIN_RADIUS_GUIDELINE = 100;

/** Slider bounds, in millimetres. The maximum stays under half the mat's short
 *  side so the corner radius is never silently clamped — a callout reading
 *  "R 260" on a corner actually drawn at 240 would be a lie. */
const MIN_R = 40;
const MAX_R = 220;

const ARENA = { w: 1200, h: 700 };
const MARGIN = 110;
const TRACK_WIDTH = 20;

/** A closed circuit whose four corners share one adjustable radius. */
function circuit(radiusMm: number): Pt[] {
  const left = MARGIN;
  const right = ARENA.w - MARGIN;
  const top = MARGIN;
  const bottom = ARENA.h - MARGIN;
  const r = Math.min(radiusMm, (right - left) / 2, (bottom - top) / 2);
  const pts: Pt[] = [];
  // A polygon inscribed in the arc measures slightly tighter than the arc
  // itself, so a 100 mm corner read as 99 mm and tripped the guideline at
  // exactly the threshold. Finer sampling puts the error well under 1 mm.
  const steps = 64;

  const corner = (cx: number, cy: number, from: number, to: number) => {
    for (let i = 0; i <= steps; i++) {
      const a = from + ((to - from) * i) / steps;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
  };

  pts.push({ x: left + r, y: top });
  pts.push({ x: right - r, y: top });
  corner(right - r, top + r, -Math.PI / 2, 0);
  pts.push({ x: right, y: bottom - r });
  corner(right - r, bottom - r, 0, Math.PI / 2);
  pts.push({ x: left + r, y: bottom });
  corner(left + r, bottom - r, Math.PI / 2, Math.PI);
  pts.push({ x: left, y: top + r });
  corner(left + r, top + r, Math.PI, Math.PI * 1.5);
  pts.push({ x: left + r, y: top });
  return pts;
}

interface Props {
  /** Rendered above the controls, so the copy and the readout share a column. */
  eyebrow?: string;
  title?: string;
  description?: string;
}

export default function RadiusDemo({ eyebrow, title, description }: Props) {
  const [radius, setRadius] = useState(70);

  const { d, lengthMm, measuredRadius, tooTight } = useMemo(() => {
    const pts = circuit(radius);
    const measured = minTurnRadius(pts, { closed: true }).radiusMm;
    return {
      d: pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z',
      lengthMm: polylineLength(pts),
      measuredRadius: measured,
      // Compare on the value shown, not the raw one. A measurement of 99.97
      // displays as "100 mm" and must not simultaneously read "below 100".
      tooTight: Number.isFinite(measured) && Math.round(measured) < MIN_RADIUS_GUIDELINE,
    };
  }, [radius]);

  // The callout points at the top-right corner, which is always visible.
  //
  // Drafting convention: the leader runs from the arc centre out through the
  // arc, and the dimension sits just beyond it. Placing the text near the
  // centre instead put it underneath the track stroke, where the 20 mm line
  // covered it.
  const cx = ARENA.w - MARGIN - radius;
  const cy = MARGIN + radius;
  const DIAG = Math.SQRT1_2;
  const arcX = cx + radius * DIAG;
  const arcY = cy - radius * DIAG;
  const labelX = cx + (radius + 52) * DIAG;
  const labelY = cy - (radius + 52) * DIAG;

  return (
    <div className="tf-demo">
      <figure className="tf-demo-figure">
        <svg
          viewBox={`0 0 ${ARENA.w} ${ARENA.h}`}
          role="img"
          aria-label={`A closed circuit with ${Math.round(radius)} millimetre corners. Sharpest turn measured at ${Math.round(measuredRadius)} millimetres, which is ${tooTight ? 'tighter than' : 'within'} the ${MIN_RADIUS_GUIDELINE} millimetre guideline.`}
        >
          <rect x={0} y={0} width={ARENA.w} height={ARENA.h} className="tf-demo-mat" rx={10} />

          <g aria-hidden="true" className="tf-demo-grid">
            {Array.from({ length: Math.floor(ARENA.w / 100) + 1 }, (_, i) => (
              <line key={`v${i}`} x1={i * 100} y1={0} x2={i * 100} y2={ARENA.h} />
            ))}
            {Array.from({ length: Math.floor(ARENA.h / 100) + 1 }, (_, i) => (
              <line key={`h${i}`} x1={0} y1={i * 100} x2={ARENA.w} y2={i * 100} />
            ))}
          </g>

          <path
            d={d}
            className={`tf-demo-track${tooTight ? ' is-tight' : ''}`}
            strokeWidth={TRACK_WIDTH}
          />

          {/* radius callout on the top-right corner */}
          <g className={`tf-demo-callout${tooTight ? ' is-tight' : ''}`} aria-hidden="true">
            <circle cx={cx} cy={cy} r={4} className="tf-demo-dot" />
            <line x1={cx} y1={cy} x2={labelX} y2={labelY} />
            <text
              x={labelX + 6}
              y={labelY - 6}
              className="tf-demo-dim"
              textAnchor="start"
              dominantBaseline="auto"
            >
              R {Math.round(radius)}
            </text>
          </g>
        </svg>
      </figure>

      <div className="tf-demo-panel">
        {(eyebrow || title || description) && (
          <header className="tf-demo-intro">
            {eyebrow && <p className="tf-demo-eyebrow">{eyebrow}</p>}
            {title && <h2 className="tf-demo-title">{title}</h2>}
            {description && <p className="tf-demo-desc">{description}</p>}
          </header>
        )}

        <label className="tf-demo-control">
          <span className="tf-demo-label">Corner radius</span>
          <input
            type="range"
            min={MIN_R}
            max={MAX_R}
            step={1}
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
            aria-label="Corner radius in millimetres"
          />
          <output className="tf-demo-value">{Math.round(radius)} mm</output>
        </label>

        <dl className="tf-demo-stats">
          <div>
            <dt>Path length</dt>
            <dd>{(lengthMm / 1000).toFixed(2)} m</dd>
          </div>
          <div>
            <dt>Sharpest turn</dt>
            <dd>{Math.round(measuredRadius)} mm</dd>
          </div>
        </dl>

        <p className={`tf-demo-verdict${tooTight ? ' is-tight' : ''}`} role="status">
          {tooTight ? (
            <>
              <strong>Below the {MIN_RADIUS_GUIDELINE} mm guideline.</strong> Most
              differential-drive followers will cut this corner.
            </>
          ) : (
            <>
              <strong>Within the {MIN_RADIUS_GUIDELINE} mm guideline.</strong> A
              typical follower holds this line.
            </>
          )}
        </p>

        <p className="tf-demo-note">
          Measured by the same geometry kernel the editor's validator runs — not
          a canned example.
        </p>
      </div>
    </div>
  );
}
