/** The route the checks and the robot follow, how fast it can be driven, and the robot itself. */
import { useMemo } from 'react';
import { findPath } from '@/core/document/paths';
import type { TrackDocument } from '@/core/document/types';
import { pointAtS } from '@/core/geometry/path';
import { angleOf, scale as times, toDeg } from '@/core/geometry/vec';
import { frameAt } from '@/core/robot/drive';
import { robotShape } from '@/core/robot/shape';
import type { Choice } from '../analysis.worker';
import { useAnalysis } from '../state/analysis';
import { TURN_NAME, namesOf, nextTurn } from '../state/route';
import { useDrive } from '../state/drive';
import { useStudio } from '../state/store';
import { type View, toScreen } from './view';

/** Results of the last check, if they still describe the track on the screen. */
function useCurrent() {
  const doc = useStudio((s) => s.history.present);
  const clean = useStudio((s) => s.draft === null);
  const { result, of } = useAnalysis();
  return clean && result && of === doc ? { doc, result } : null;
}

const ARROW_EVERY_PX = 110;
const MOST_ARROWS = 400;

const TURN_PATH = { left: 'M4 5V1a3 3 0 0 0-3-3h-4M-1-5l-3 3 3 3', right: 'M-4 5V1a3 3 0 0 1 3-3h4M1-5l3 3-3 3', straight: 'M0 5V-4M-3.5-1L0-4.5 3.5-1' } as const;

/**
 * Like a road sign, the mark stands before the junction, on the line the robot comes by, and its arrow
 * points where the robot goes. So every time it comes to the same junction has a mark of its own.
 */
const SIGN_BEFORE_PX = 20;

function Junction({ doc, choice, name, view }: { doc: TrackDocument; choice: Choice; name: string; view: View }) {
  const line = findPath(doc, choice.arrive.pathId)?.path;
  if (!line) return null;
  const way = choice.arrive.forward ? 1 : -1;
  const before = (mm: number) => pointAtS(line, choice.arrive.s - way * Math.min(mm, choice.legMm / 2));
  const p = toScreen(view, before(SIGN_BEFORE_PX / view.scale).point);
  const heading = toDeg(angleOf(times(before(1).tangent, way)));
  const open = choice.options.length > 1;
  const taken = choice.taken ?? 'straight';
  return (
    <g
      className={`junction${choice.why === 'guess' ? ' is-guess' : ''}${open ? ' is-open' : ''}`} transform={`translate(${p.x} ${p.y})`}
      onPointerDown={open ? (e) => { e.stopPropagation(); nextTurn(choice); } : undefined}
    >
      <title>{`${name}: ${TURN_NAME[taken].toLowerCase()}. ${open ? 'Click to send the robot another way.' : 'There is no other way.'}`}</title>
      <circle className="junction-reach" r={14} />
      <circle r={11} />
      <path d={TURN_PATH[taken]} transform={`rotate(${heading + 90})`} />
    </g>
  );
}

export function Route({ view }: { view: View }) {
  const wanted = useStudio((s) => s.settings.showRoute || s.panel === 'drive');
  const size = useStudio((s) => s.size);
  const current = useCurrent();
  const step = ARROW_EVERY_PX / view.scale;
  const arrows = useMemo(() => {
    if (!wanted || !current) return [];
    const list: { x: number; y: number; angle: number }[] = [];
    let carry = step / 2;
    for (const leg of current.result.route.legs) {
      const line = findPath(current.doc, leg.pathId);
      if (!line) continue;
      const way = Math.sign(leg.to - leg.from) || 1;
      const total = Math.abs(leg.to - leg.from);
      let s = carry;
      for (; s < total && list.length < MOST_ARROWS; s += step) {
        const { point, tangent } = pointAtS(line.path, leg.from + way * s);
        list.push({ ...point, angle: toDeg(angleOf(times(tangent, way))) });
      }
      carry = s - total;
    }
    return list;
  }, [wanted, current?.doc, current?.result, step]);
  if (!wanted || !current) return null;
  const { choices } = current.result.route;
  const names = namesOf(choices);
  return (
    <g className="route">
      {arrows.map((a, i) => {
        const p = toScreen(view, a);
        if (p.x < -20 || p.y < -20 || p.x > size.w + 20 || p.y > size.h + 20) return null;
        return <path key={i} className="route-arrow" d="M-4-5l5 5-5 5" transform={`translate(${p.x} ${p.y}) rotate(${a.angle})`} />;
      })}
      {choices.map((c, i) => <Junction key={i} doc={current.doc} choice={c} name={[names[i].junction, names[i].again].filter(Boolean).join(', ')} view={view} />)}
    </g>
  );
}

/** Slow is red, fast is blue. The two ends stay apart for people who cannot tell red from green. */
export const SPEED_COLORS = ['#d7263d', '#f46036', '#d9a404', '#2e9e6b', '#1b7fd1'] as const;

export function Speeds({ view }: { view: View }) {
  const wanted = useStudio((s) => s.panel === 'drive');
  const current = useCurrent();
  const speeds = current?.result.speeds;
  const parts = useMemo(() => {
    if (!wanted || !speeds) return [];
    const list: { d: string; level: number }[] = [];
    const level = (v: number) => Math.min(SPEED_COLORS.length - 1, Math.floor((v / Math.max(speeds.top, 1e-6)) * SPEED_COLORS.length));
    for (let i = 1; i < speeds.points.length; i++) {
      const [a, b] = [speeds.points[i - 1], speeds.points[i]];
      const l = level((speeds.speed[i - 1] + speeds.speed[i]) / 2);
      const last = list[list.length - 1];
      if (last?.level === l) last.d += `L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
      else list.push({ level: l, d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}` });
    }
    return list;
  }, [wanted, speeds]);
  if (parts.length === 0 || !current) return null;
  const width = Math.max(current.doc.line.widthMm * 0.55, 3 / view.scale);
  return (
    <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={width}>
      {parts.map((p, i) => <path key={i} d={p.d} stroke={SPEED_COLORS[p.level]} />)}
    </g>
  );
}

export function Robot({ view }: { view: View }) {
  const doc = useStudio((s) => s.history.present);
  const wanted = useStudio((s) => s.panel === 'drive' && s.draft === null);
  const drive = useAnalysis((s) => s.drive);
  const t = useDrive((s) => s.t);
  const run = drive && drive.of === doc ? drive.result : null;
  const frame = wanted && run ? frameAt(run, t) : null;
  if (!frame || !run) return null;
  const lost = run.lostAt && t >= run.seconds - 0.02 ? toScreen(view, run.lostAt) : null;
  const { body, wheels, sensors } = robotShape(doc.robot);
  return (
    <>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.scale}) translate(${frame.x} ${frame.y}) rotate(${toDeg(frame.heading)})`} className="robot">
        <rect className="robot-body" {...body} />
        {wheels.map((w, i) => <rect key={i} className="robot-wheel" {...w} />)}
        {sensors.map((c, i) => <circle key={i} className="robot-sensor" {...c} fillOpacity={0.25 + 0.75 * (frame.sensors[i] ?? 0)} />)}
      </g>
      {lost && <g className="lost" transform={`translate(${lost.x} ${lost.y})`}><circle r={12} /><path d="M-5-5L5 5M5-5L-5 5" /></g>}
    </>
  );
}
