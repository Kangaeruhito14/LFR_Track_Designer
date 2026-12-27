/** What the checks measured, against which rulebook, and what to do about it. */
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { nameOf } from '@/core/document/make';
import * as B from '@/core/geometry/bounds';
import { PAPERS } from '@/core/print/options';
import { reportPages } from '@/core/print/report';
import { show } from '@/core/rules/checks/check';
import { FIX_LABEL, applyAll, canFix } from '@/core/rules/fix';
import { PROFILES } from '@/core/rules/profiles';
import { type Problem, STATUS_TEXT, problemsOf, profileOf } from '@/core/rules/report';
import type { Finding, Fix, RuleProfile, RuleResult, Severity } from '@/core/rules/types';
import { countOf, toUnit, trimNumber } from '@/core/units';
import { Button } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { downloadPdf } from '../commands/output';
import { runCommand } from '../commands/table';
import { useAnalysis } from '../state/analysis';
import { currentDoc, edit, select, set, useStudio, zoomTo } from '../state/store';
import { Select } from '../ui/controls';

const ICON: Readonly<Record<Severity, IconName>> = { error: 'error', warning: 'warning', info: 'info' };
const NAME: Readonly<Record<Severity, string>> = { error: 'Problem', warning: 'Warning', info: 'Note' };

/** Points places out on the board, and comes closer when they could be overlooked. */
function lookAt(places: readonly Finding[]): void {
  set({ finding: places.length === 1 ? places[0].id : null });
  const known = new Set(currentDoc().elements.map((e) => e.id));
  const ids = [...new Set(places.flatMap((f) => f.elementIds))].filter((id) => known.has(id));
  if (ids.length > 0) select(ids);
  const points = places.flatMap((f) => f.at);
  if (points.length === 0) return;
  const box = B.ofPoints(points);
  zoomTo(B.expand(box, Math.max(180, B.width(box) * 0.25)));
}

function Repair({ fixes }: { fixes: readonly Fix[] }) {
  const doc = useStudio((s) => s.history.present);
  const possible = fixes.filter((fix) => canFix(doc, fix));
  if (possible.length === 0) return null;
  const label = FIX_LABEL[possible[0].kind];
  return <Button small icon="fix" onClick={() => edit(label, (now) => applyAll(now, possible))}>{label}{possible.length > 1 ? ` (${possible.length})` : ''}</Button>;
}

/** One of several places with the same problem. */
function Place({ finding }: { finding: Finding }) {
  const on = useStudio((s) => s.finding === finding.id);
  const element = useStudio((s) => s.history.present.elements.find((e) => e.id === finding.elementIds[0]));
  const unit = useStudio((s) => s.history.present.displayUnit);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => { if (on) row.current?.scrollIntoView({ block: 'nearest' }); }, [on]);
  const [at] = finding.at;
  const where = (mm: number) => trimNumber(toUnit(mm, unit), unit === 'mm' ? 0 : 1);
  return (
    <li ref={row} className={on ? 'is-on' : undefined}>
      <button type="button" aria-pressed={on} onClick={() => lookAt([finding])}>
        <span>{element ? nameOf(element) : 'Track'}</span>
        {finding.measured !== undefined && finding.unit !== undefined && <b>{show(finding.measured, finding.unit)}</b>}
        {at && <small>x {where(at.x)} y {where(at.y)}</small>}
      </button>
      {on && <p>{finding.detail}</p>}
    </li>
  );
}

function Entry({ problem }: { problem: Problem }) {
  const { places, severity } = problem;
  const count = places.length + problem.more;
  const inside = useStudio((s) => places.some((f) => f.id === s.finding));
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  // A pin on the board was clicked: its entry opens and comes into view.
  useEffect(() => {
    if (!inside) return;
    setOpen(true);
    if (count === 1) row.current?.scrollIntoView({ block: 'nearest' });
  }, [inside, count]);
  const choose = () => {
    if (count > 1) setOpen(!open);
    if (count === 1 || !open) lookAt(places);
  };
  return (
    <li ref={row} className={`finding finding-${severity}${inside && count === 1 ? ' is-on' : ''}`}>
      <button type="button" className="finding-main" {...(count > 1 ? { 'aria-expanded': open } : { 'aria-pressed': inside })} onClick={choose}>
        <Icon name={ICON[severity]} size={18} />
        <span>
          <b><span className="visually-hidden">{NAME[severity]}: </span>{problem.title}</b>
          {count > 1 && <small className="finding-count">In {count} places<Icon name="down" size={13} /></small>}
          {problem.detail && <span>{problem.detail}</span>}
          {problem.clause && <small className="clause">Rule {problem.clause}</small>}
        </span>
      </button>
      <Repair fixes={places.flatMap((f) => (f.fix ? [f.fix] : []))} />
      {count > 1 && open && (
        <ol className="places">
          {places.map((f) => <Place key={f.id} finding={f} />)}
          {problem.more > 0 && <li className="note">and {problem.more} more</li>}
        </ol>
      )}
    </li>
  );
}

const OUTCOME: Readonly<Record<RuleResult['outcome'], { icon: IconName; name: string }>> = {
  pass: { icon: 'check', name: 'Fine' }, problem: { icon: 'error', name: 'Not met' }, manual: { icon: 'person', name: 'Look yourself' }, unspecified: { icon: 'minus', name: 'Not in the rulebook' },
  'not-applicable': { icon: 'minus', name: 'Nothing on this track' },
};

function Rule({ result }: { result: RuleResult }) {
  const { icon, name } = OUTCOME[result.outcome];
  const soft = result.outcome === 'problem' && result.item.severity !== 'error';
  return (
    <li className={`rule rule-${soft ? 'soft' : result.outcome}`}>
      <Icon name={soft ? 'warning' : icon} size={16} />
      <span>
        <span>{result.item.text}</span>
        <small>{name}{result.measured ? `. Measured: ${result.measured}` : ''}{result.item.clause ? `. Rule ${result.item.clause}` : ''}</small>
      </span>
    </li>
  );
}

function Rules({ results }: { results: readonly RuleResult[] }) {
  const manual = results.filter((r) => r.outcome === 'manual');
  const measured = results.filter((r) => r.outcome === 'pass' || r.outcome === 'problem');
  const rest = results.filter((r) => r.outcome === 'unspecified' || r.outcome === 'not-applicable');
  const block = (title: string, list: readonly RuleResult[], open: boolean): ReactNode => list.length > 0 && (
    <details className="section" open={open}>
      <summary>{title} <small>{list.length}</small></summary>
      <ul className="rules">{list.map((r) => <Rule key={r.item.check} result={r} />)}</ul>
    </details>
  );
  return <>{block('You have to judge these', manual, true)}{block('Measured', measured, false)}{block('Not checked', rest, false)}</>;
}

const YOURS = 'yours';

function Rulebook({ profile, own }: { profile: RuleProfile; own: boolean }) {
  const change = (id: string): void => {
    if (id !== YOURS) edit('Change rulebook', (doc) => ({ ...doc, rules: { profileId: id } }));
  };
  const option = (p: RuleProfile) => ({ value: p.id, label: p.name });
  return (
    <div className="rulebook">
      <Select
        label="Check against" wide value={own ? YOURS : profile.id} onChange={change}
        groups={[
          ...(own ? [{ label: 'Saved with this track', options: [{ value: YOURS, label: profile.name }] }] : []),
          { label: 'No rulebook yet', options: PROFILES.filter((p) => !p.sourceUrl).map(option) },
          { label: 'Published rulebooks', options: PROFILES.filter((p) => p.sourceUrl).map(option) },
        ]}
      />
      <p className="note">{profile.summary}</p>
      <p className="note">
        {profile.sourceUrl ? <>{profile.organiser}, {profile.edition}. <a href={profile.sourceUrl} target="_blank" rel="noopener noreferrer">Read the rulebook<Icon name="external" size={13} /></a>{profile.readOn && <>. We read it on {new Date(profile.readOn).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</>}.</>
          : own ? 'Your own limits. They are saved with this track.' : `${profile.edition}.`}
      </p>
      <Button small icon="gear" onClick={() => runCommand('rules')}>Change the limits</Button>
    </div>
  );
}

function Report() {
  const report = useAnalysis((s) => s.result?.report);
  const [busy, setBusy] = useState(false);
  if (!report || report.status === 'not-checked') return null;
  const make = async () => {
    setBusy(true);
    const doc = currentDoc();
    await downloadPdf(doc, reportPages(doc, report, PAPERS[0], new Date().toLocaleDateString(undefined, { dateStyle: 'long' })), 'checks');
    setBusy(false);
  };
  return <Button small icon="download" disabled={busy} onClick={() => void make()}>{busy ? 'Making the PDF…' : 'Report as PDF'}</Button>;
}

export function Checks() {
  const doc = useStudio((s) => s.history.present);
  const { result, state, of } = useAnalysis();
  const profile = profileOf(doc);
  const problems = result ? problemsOf(result.report) : [];
  const old = of !== doc;
  return (
    <div className="checks">
      <Rulebook profile={profile} own={doc.rules.custom !== undefined} />
      {state === 'too-slow' && <p className="note note-warn">This track is too detailed to be checked in time, so nothing here was checked. Fewer lines, or shorter ones, make it possible.</p>}
      {state === 'failed' && <p className="note note-warn">The check stopped unexpectedly, so nothing here was checked.</p>}
      {result && (
        <div className={old ? 'is-old' : undefined} aria-busy={old}>
          <p className={`verdict verdict-${result.report.status}`} role="status">
            <Icon name={result.report.status === 'problems' ? 'warning' : result.report.status === 'not-checked' ? 'info' : 'check'} />
            <span>
              {result.report.status === 'problems' ? <>{countOf(problems.filter((p) => p.severity !== 'info').length, 'thing')} to look at</> : STATUS_TEXT[result.report.status]}
              <small>We measure the drawing. The organiser decides whether a track is allowed.</small>
            </span>
          </p>
          {problems.length > 0 && <ul className="findings">{problems.map((p) => <Entry key={`${result.report.profile.id} ${p.id}`} problem={p} />)}</ul>}
          <Rules results={result.report.rules} />
          <div className="buttons group"><Report /></div>
        </div>
      )}
      {!result && state === 'waiting' && <p className="note">Checking…</p>}
    </div>
  );
}
