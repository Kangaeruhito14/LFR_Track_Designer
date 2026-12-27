/** What the checks measured, against which rulebook, and what to do about it. */
import { type ReactNode, useState } from 'react';
import * as B from '@/core/geometry/bounds';
import { PAPERS } from '@/core/print/options';
import { reportPages } from '@/core/print/report';
import { FIX_LABEL, applyFix, canFix } from '@/core/rules/fix';
import { PROFILES } from '@/core/rules/profiles';
import { STATUS_TEXT, allFindings, profileOf } from '@/core/rules/report';
import type { Finding, RuleProfile, RuleResult, Severity } from '@/core/rules/types';
import { downloadPdf } from '../commands/output';
import { runCommand } from '../commands/table';
import { useAnalysis } from '../state/analysis';
import { countOf } from '../state/elements';
import { currentDoc, edit, select, set, useStudio, zoomTo } from '../state/store';
import { Button, Select } from '../ui/controls';
import { Icon, type IconName } from '../ui/Icon';

const ICON: Readonly<Record<Severity, IconName>> = { error: 'error', warning: 'warning', info: 'info' };
const NAME: Readonly<Record<Severity, string>> = { error: 'Problem', warning: 'Warning', info: 'Note' };

/** Points the finding out on the board, and comes closer when it could be overlooked. */
function lookAt(f: Finding): void {
  set({ finding: f.id });
  const known = new Set(currentDoc().elements.map((e) => e.id));
  const ids = f.elementIds.filter((id) => known.has(id));
  if (ids.length > 0) select(ids);
  if (f.at.length === 0) return;
  const box = B.ofPoints(f.at);
  zoomTo(B.expand(box, Math.max(180, B.width(box) * 0.25)));
}

function Item({ finding }: { finding: Finding }) {
  const on = useStudio((s) => s.finding === finding.id);
  const { fix } = finding;
  return (
    <li className={`finding finding-${finding.severity}${on ? ' is-on' : ''}`}>
      <button type="button" className="finding-main" aria-pressed={on} onClick={() => lookAt(finding)}>
        <Icon name={ICON[finding.severity]} size={18} />
        <span>
          <b><span className="visually-hidden">{NAME[finding.severity]}: </span>{finding.title}{finding.at.length > 1 && <small> in {finding.at.length} places</small>}</b>
          <span>{finding.detail}</span>
          {finding.clause && <small className="clause">Rule {finding.clause}</small>}
        </span>
      </button>
      {fix && canFix(currentDoc(), fix) && (
        <Button small icon="fix" onClick={() => edit(FIX_LABEL[fix.kind], (doc) => applyFix(doc, fix))}>{FIX_LABEL[fix.kind]}</Button>
      )}
    </li>
  );
}

const FEW = 8;

function Findings({ findings }: { findings: readonly Finding[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? findings : findings.slice(0, FEW);
  return (
    <ul className="findings">
      {shown.map((f) => <Item key={f.id} finding={f} />)}
      {findings.length > shown.length && <li><button type="button" className="link" onClick={() => setAll(true)}>Show {findings.length - shown.length} more</button></li>}
    </ul>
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
    await downloadPdf(doc, reportPages(doc, report, PAPERS[0], new Date().toLocaleDateString()), 'checks');
    setBusy(false);
  };
  return <Button small icon="download" disabled={busy} onClick={() => void make()}>{busy ? 'Making the PDF…' : 'Report as PDF'}</Button>;
}

export function Checks() {
  const doc = useStudio((s) => s.history.present);
  const { result, state, of } = useAnalysis();
  const profile = profileOf(doc);
  const findings = result ? allFindings(result.report) : [];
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
              {result.report.status === 'problems' ? <>{countOf(findings.filter((f) => f.severity !== 'info').length, 'thing')} to look at</> : STATUS_TEXT[result.report.status]}
              <small>We measure the drawing. The organiser decides whether a track is allowed.</small>
            </span>
          </p>
          {findings.length > 0 && <Findings key={result.report.profile.id} findings={findings} />}
          <Rules results={result.report.rules} />
          <div className="buttons group"><Report /></div>
        </div>
      )}
      {!result && state === 'waiting' && <p className="note">Checking…</p>}
    </div>
  );
}
