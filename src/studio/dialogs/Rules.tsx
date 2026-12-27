/** Your own rulebook: a copy of the one in use, with limits you can change. */
import { useState } from 'react';
import { CHECKS } from '@/core/rules/checks';
import type { Check, LimitField } from '@/core/rules/checks/check';
import { profileOf } from '@/core/rules/report';
import type { Limit, RuleItem, RuleProfile, Severity } from '@/core/rules/types';
import { Button, IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { currentDoc, edit, set } from '../state/store';
import { NumberField, Select, TextField } from '../ui/controls';
import { Dialog, closeDialog } from '../ui/Dialog';

const FIELD: Readonly<Record<LimitField, string>> = { min: 'At least', max: 'At most', target: 'Exactly', tolerance: 'Give or take', allowed: 'Allowed' };
const checkOf = (item: RuleItem): Check | undefined => (Object.hasOwn(CHECKS, item.check) ? CHECKS[item.check] : undefined);

function LimitInput({ check, field, limit, onChange }: { check: Check; field: LimitField; limit: Limit; onChange: (limit: Limit) => void }) {
  const change = (value: number | boolean | undefined): void => {
    const { [field]: _, ...rest } = limit;
    onChange(value === undefined ? rest : { ...rest, [field]: value });
  };
  if (field === 'allowed') {
    return <Select bare label={FIELD.allowed} value={limit.allowed === false ? 'no' : 'yes'} options={[{ value: 'yes', label: 'Allowed' }, { value: 'no', label: 'Not allowed' }]} onChange={(v) => change(v === 'yes')} />;
  }
  const value = limit[field];
  return (
    <span className="limit">
      <span>{FIELD[field]}</span>
      <NumberField
        bare label={`${FIELD[field]}`} kind={check.unit === 'mm' ? 'length' : check.unit === 'deg' ? 'angle' : 'plain'} suffix={check.unit === 'm²' ? 'm²' : check.unit === 'deg' ? '°' : ''}
        value={value ?? null} placeholder="No limit" min={0} max={1_000_000} onChange={change}
      />
      {value !== undefined && <IconButton icon="close" size={12} label={`Remove “${FIELD[field].toLowerCase()}”`} onClick={() => change(undefined)} />}
    </span>
  );
}

/** Words for a rule somebody has just made, so that reports can be read without this window. */
const wordsFor = (check: Check): string => `${check.label}: limit set for this track.`;

function RuleRow({ item, onChange, onRemove }: { item: RuleItem; onChange: (item: RuleItem) => void; onRemove: () => void }) {
  const check = checkOf(item);
  const measured = item.status === 'limit' && check;
  return (
    <li className="rule-edit">
      <TextField bare label="What the rule says" value={item.text} maxLength={300} onChange={(text) => { if (text.trim()) onChange({ ...item, text: text.trim() }); }} />
      <div className="rule-limits">
        {measured ? check.uses.map((f) => <LimitInput key={f} check={check} field={f} limit={item.limit ?? {}} onChange={(limit) => onChange({ ...item, limit })} />)
          : item.status === 'unspecified' && check ? <Button small onClick={() => onChange({ ...item, status: 'limit', limit: {}, severity: 'warning' })}>Set a limit</Button>
            : <span className="note">A person has to judge this. It appears in the report as a reminder.</span>}
        {measured && (
          <Select<Severity> bare label="How serious it is" value={item.severity} options={[{ value: 'error', label: 'Problem' }, { value: 'warning', label: 'Warning' }, { value: 'info', label: 'Note' }]} onChange={(severity) => onChange({ ...item, severity })} />
        )}
      </div>
      <IconButton icon="trash" label="Remove this rule" tip="left" onClick={onRemove} />
    </li>
  );
}

export function Rules() {
  const [profile, setProfile] = useState<RuleProfile>(() => {
    const now = profileOf(currentDoc());
    if (currentDoc().rules.custom) return now;
    return { ...now, id: 'own', name: `${now.name} (changed)`, edition: 'Changed for this track', organiser: now.organiser };
  });
  const { items } = profile;
  const setItems = (next: readonly RuleItem[]) => setProfile({ ...profile, items: next });
  const missing = Object.entries(CHECKS).filter(([key]) => !items.some((i) => i.check === key));

  const add = (key: string): void => {
    if (key === 'manual') {
      setItems([...items, { check: `own-${Date.now().toString(36)}`, status: 'manual', severity: 'warning', text: 'Something a person has to look at' }]);
      return;
    }
    const check = CHECKS[key];
    setItems([...items, { check: key, status: 'limit', limit: check.uses[0] === 'allowed' ? { allowed: false } : {}, severity: 'warning', text: wordsFor(check) }]);
  };
  const save = (): void => {
    edit('Change rules', (doc) => ({ ...doc, rules: { ...doc.rules, custom: profile } }));
    set({ panel: 'checks' });
    closeDialog();
  };
  return (
    <Dialog
      title="Your own rules" size="large" about="A copy that is saved with this track. The published rulebook itself stays as it is."
      footer={<><span className="foot-gap" /><Button tone="quiet" onClick={closeDialog}>Cancel</Button><Button tone="primary" onClick={save}>Use these rules</Button></>}
    >
      <div className="rules-dialog">
        <div className="fields">
          <TextField label="Name" value={profile.name} maxLength={120} onChange={(name) => { if (name.trim()) setProfile({ ...profile, name: name.trim() }); }} />
        </div>
        <ul className="rule-list">
          {items.map((item, i) => (
            <RuleRow key={item.check} item={item} onChange={(next) => setItems(items.map((x, j) => (j === i ? next : x)))} onRemove={() => setItems(items.filter((_, j) => j !== i))} />
          ))}
        </ul>
        <label className="rule-add">
          <Icon name="plus" size={16} />
          <span className="select">
            <select value="" aria-label="Add a rule" onChange={(e) => { if (e.target.value) add(e.target.value); }}>
              <option value="">Add a rule…</option>
              {missing.map(([key, c]) => <option key={key} value={key}>{c.label}</option>)}
              <option value="manual">A rule for people, in your own words</option>
            </select>
            <Icon name="down" size={14} />
          </span>
        </label>
      </div>
    </Dialog>
  );
}
