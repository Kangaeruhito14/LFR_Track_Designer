/** The test drive: which robot, which way at each junction, and what happened on the way. */
import { ROBOT_FIELDS, ROBOT_PRESETS, type RobotProfile } from '@/core/robot/profile';
import { type DriveResult, STRAIN_STEP_MM, sensorOffsets } from '@/core/robot/drive';
import type { Turn } from '@/core/document/types';
import { routeProblem } from '@/core/rules/drawing';
import type { Finding } from '@/core/rules/types';
import { formatDistance } from '@/core/units';
import { Button, IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import type { Choice } from '../analysis.worker';
import { SPEED_COLORS } from '../canvas/Drive';
import { useAnalysis } from '../state/analysis';
import { pause, play, runDrive, seek, useDrive } from '../state/drive';
import { TURN_NAME, chooseTurn, namesOf } from '../state/route';
import { currentDoc, edit, useDoc, useStudio, zoomTo } from '../state/store';
import { NumberField, Segmented, Select } from '../ui/controls';
import { Repair, Section } from './parts';

const seconds = (s: number): string => `${s.toFixed(1)} s`;

// ── What happened ─────────────────────────────────────────────────────────

/** A drive that took place. */
type Run = DriveResult & { readonly status: Exclude<DriveResult['status'], 'no-route'> };
const tookPlace = (result: DriveResult): result is Run => result.status !== 'no-route';

function outcome(run: Run): { icon: IconName; tone: string; title: string; text: string } {
  const at = run.lostS === undefined ? '' : ` after ${formatDistance(run.lostS)}`;
  switch (run.status) {
    case 'finished':
      return { icon: 'check', tone: 'passed', title: `Finished in ${seconds(run.seconds)}`, text: `${formatDistance(run.courseMm)}, on average ${(run.courseMm / 1000 / Math.max(run.seconds, 0.01)).toFixed(2)} m/s` };
    case 'lost':
      return { icon: 'warning', tone: 'problems', title: `Lost the line${at}`, text: 'Drive slower, choose another robot, or make this part of the track easier.' };
    case 'stuck':
      return { icon: 'warning', tone: 'problems', title: `Got stuck${at}`, text: 'The robot did not come further for a while.' };
  }
}

/** What the robot needs before it can set off, in the words of the checks and with the same repair. */
function NoRoute({ why }: { why: Finding | undefined }) {
  return (
    <div className="verdict verdict-problems" role="status">
      <Icon name="warning" />
      <span>
        {why?.title ?? 'There is no route to drive yet'}
        <small>{why?.detail ?? 'The robot needs a line with a start on it, and a finish unless the line comes back to the start.'}</small>
      </span>
      {why?.fix && <Repair fixes={[why.fix]} />}
    </div>
  );
}

const WIDE = 260;
const HIGH = 56;

/** How far the sensors were from the middle of the line, along the course. Click to go there. */
function Strain({ run, robot }: { run: Run; robot: RobotProfile }) {
  const t = useDrive((s) => s.t);
  const reach = Math.max(...sensorOffsets(robot));
  const n = run.strain.length;
  if (n < 2) return null;
  const top = reach * 1.15;
  const x = (i: number) => (i / (n - 1)) * WIDE;
  const y = (v: number) => HIGH - (Math.min(v, top) / top) * HIGH;
  const d = `M0 ${HIGH}${run.strain.map((v, i) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')}L${WIDE} ${HIGH}Z`;
  const now = run.frames.find((f) => f.t >= t) ?? run.frames[run.frames.length - 1];
  const at = (Math.min(now?.s ?? 0, run.courseMm) / Math.max(run.courseMm, 1)) * WIDE;
  return (
    <figure className="strain">
      <figcaption>Distance from the line <span>edge of the sensors</span></figcaption>
      <svg
        viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="none" role="img" aria-label={`The sensors were at most ${Math.round(Math.max(...run.strain))} mm from the middle of the line. They reach ${Math.round(reach)} mm.`}
        onPointerDown={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const s = ((e.clientX - box.left) / box.width) * run.courseMm;
          const frame = run.frames.find((f) => f.s >= s);
          if (frame) seek(frame.t);
        }}
      >
        <path className="strain-area" d={d} />
        <line className="strain-limit" x1={0} x2={WIDE} y1={y(reach)} y2={y(reach)} />
        <line className="strain-now" x1={at} x2={at} y1={0} y2={HIGH} />
      </svg>
      <p className="note">Measured every {STRAIN_STEP_MM} mm. Where the hill touches the line at the top, the robot nearly lost the track.</p>
    </figure>
  );
}

function Player({ run }: { run: Run }) {
  const { t, playing, rate } = useDrive();
  const robot = useDoc().robot;
  const { icon, tone, title, text } = outcome(run);
  return (
    <>
      <div className="player">
        <IconButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} onClick={() => (playing ? pause() : play())} />
        <input type="range" min={0} max={run.seconds} step={0.01} value={Math.min(t, run.seconds)} aria-label="Time" aria-valuetext={seconds(t)} onChange={(e) => seek(Number(e.target.value))} />
        <output>{seconds(Math.min(t, run.seconds))}</output>
        <Select bare label="Playback speed" value={String(rate)} options={['0.25', '0.5', '1', '2', '4'].map((v) => ({ value: v, label: `${v}×` }))} onChange={(v) => useDrive.setState({ rate: Number(v) })} />
      </div>
      <p className={`verdict verdict-${tone}`} role="status">
        <Icon name={icon} /><span>{title}<small>{text}</small></span>
        {run.lostAt && <Button small onClick={() => { seek(Math.max(0, run.seconds - 1)); zoomTo({ minX: run.lostAt!.x - 250, minY: run.lostAt!.y - 250, maxX: run.lostAt!.x + 250, maxY: run.lostAt!.y + 250 }); }}>Show</Button>}
      </p>
      <Strain run={run} robot={robot} />
    </>
  );
}

function Legend() {
  const top = useAnalysis((s) => s.result?.speeds?.top);
  if (!top) return null;
  return (
    <div className="legend" role="img" aria-label={`Colours on the line: from red for slow to blue for ${top.toFixed(1)} metres per second`}>
      <span>Slow</span>
      <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">{SPEED_COLORS.map((c, i) => <rect key={c} x={i * 20} width={20.5} height={8} fill={c} />)}</svg>
      <span>{top.toFixed(1)} m/s</span>
    </div>
  );
}

// ── Junctions ─────────────────────────────────────────────────────────────

const TURNS: readonly Turn[] = ['left', 'straight', 'right'];

function Junctions({ choices }: { choices: readonly Choice[] }) {
  const names = namesOf(choices);
  const open = choices.map((c, i) => ({ c, ...names[i] })).filter(({ c }) => c.options.length > 1);
  if (open.length === 0) return null;
  return (
    <Section title="Way at each junction">
      <ol className="junctions">
        {open.map(({ c, junction, again }, i) => (
          <li key={`${c.arrive.pathId} ${c.arrive.s} ${i}`}>
            <button type="button" className="link" onClick={() => zoomTo({ minX: c.point.x - 300, minY: c.point.y - 300, maxX: c.point.x + 300, maxY: c.point.y + 300 })}>{junction}{again && <span className="again"> {again}</span>}</button>
            <Segmented<Turn> bare label={again ? `${junction}, ${again}` : junction} value={c.taken} options={TURNS.filter((t) => c.options.some((o) => o.turn === t)).map((t) => ({ value: t, label: t === 'straight' ? 'Straight' : TURN_NAME[t] }))} onChange={(t) => chooseTurn(c, t)} />
            {c.why === 'guess' && <small>Nobody has decided this yet, so we took a guess.</small>}
          </li>
        ))}
      </ol>
      {currentDoc().route.turns.length > 0 && <button type="button" className="link" onClick={() => edit('Forget the ways', (doc) => ({ ...doc, route: { turns: [] } }))}>Forget all choices</button>}
    </Section>
  );
}

// ── The robot ─────────────────────────────────────────────────────────────

function Robot() {
  const robot = useDoc().robot;
  const same = ROBOT_PRESETS.find((p) => p.name === robot.name && ROBOT_FIELDS.every((f) => p[f.key] === robot[f.key]));
  return (
    <Section title="Robot">
      <Select
        label="Kind" wide value={same?.name ?? 'own'} options={[...ROBOT_PRESETS.map((p) => ({ value: p.name, label: p.name })), ...(same ? [] : [{ value: 'own', label: 'Your own measurements' }])]}
        onChange={(name) => { const preset = ROBOT_PRESETS.find((p) => p.name === name); if (preset) edit('Change robot', (doc) => ({ ...doc, robot: preset })); }}
      />
      <details className="field-wide more-fields">
        <summary>Measurements</summary>
        <div className="fields">
          {ROBOT_FIELDS.map((f) => (
            <NumberField
              key={f.key} label={f.label} kind={f.unit === 'mm' ? 'length' : f.unit === '' ? 'count' : 'plain'} suffix={f.unit === 'mm' ? '' : f.unit} value={robot[f.key]} min={f.min} max={f.max} step={f.step}
              onChange={(v) => edit('Change robot', (doc) => ({ ...doc, robot: { ...doc.robot, name: 'Own robot', [f.key]: v } }), { merge: `robot ${f.key}` })}
            />
          ))}
        </div>
      </details>
    </Section>
  );
}

export function Drive() {
  const doc = useStudio((s) => s.history.present);
  const { drive, driving, result, of } = useAnalysis();
  const pace = useDrive((s) => s.pace);
  const last = drive && drive.of === doc ? drive.result : null;
  const run = last && tookPlace(last) ? last : null;
  // The checks know the reason without a drive. Their older answer stays until the newer one is there.
  const why = result ? routeProblem(result.report.drawing) : undefined;
  const noRoute = last ? !run : doc.elements.length === 0 || result?.route.status === 'no-lines' || why !== undefined;
  return (
    <div className="drive">
      <div className="drive-go">
        <Button tone="go" icon="play" disabled={noRoute || driving === 'running'} onClick={() => void runDrive()}>{driving === 'running' ? 'Driving…' : run ? 'Drive again' : 'Start the test drive'}</Button>
        <NumberField label="How hard it is driven" kind="percent" value={Math.round(pace * 100)} min={20} max={100} step={5} onChange={(v) => useDrive.setState({ pace: v / 100 })} />
      </div>
      {driving === 'too-slow' && <p className="note note-warn">The drive took too long to work out. Try a shorter track or a faster robot.</p>}
      {driving === 'failed' && <p className="note note-warn">The drive stopped unexpectedly.</p>}
      {run && <Player run={run} />}
      {noRoute && <NoRoute why={why} />}
      {!last && !noRoute && drive && tookPlace(drive.result) && driving === 'idle' && <p className="note">The track has changed since the last drive.</p>}
      <Legend />
      {result && of === doc && <Junctions choices={result.route.choices} />}
      <Robot />
      <p className="note">A simple robot in a simple world: flat floor, even light, no obstacles. It shows which parts of a track are hard. It does not predict the time of a real robot.</p>
    </div>
  );
}
