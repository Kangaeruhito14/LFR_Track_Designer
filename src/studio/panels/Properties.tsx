/** What can be changed about the selection. With nothing selected: the board and the track as a whole. */
import type { ReactNode } from 'react';
import { type OrderMove, changeElement, changeElements, reorderElements } from '@/core/document/edit';
import { nameOf } from '@/core/document/make';
import type { LengthUnit, TrackElement } from '@/core/document/types';
import { countOf, formatDistance, formatLength } from '@/core/units';
import { Button, IconButton } from '@/ui/Button';
import { setFlag } from '../commands/arrange';
import { runCommand, useCommand, type CommandId } from '../commands/table';
import { useAnalysis } from '../state/analysis';
import { currentDoc, edit, get, useDoc, useStudio } from '../state/store';
import { ColorField, NumberField, Segmented, Select, TextField, Toggle } from '../ui/controls';
import { ElementFields } from './fields';
import { PointFields } from './PointFields';
import { Several } from './Several';

/** Changes one element as one step. Repeated changes of the same field are undone together. */
export function change<T extends TrackElement>(e: T, label: string, next: Partial<T> | ((e: T) => TrackElement), merge?: string): void {
  edit(label, (doc) => changeElement(doc, e.id, (x) => (typeof next === 'function' ? next(x as T) : ({ ...x, ...next } as TrackElement))), merge ? { merge: `${e.id} ${merge}` } : {});
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="group">
      <header><h3>{title}</h3>{action}</header>
      <div className="fields">{children}</div>
    </section>
  );
}

export function CommandButton({ id, children, icon = true }: { id: CommandId; children?: ReactNode; icon?: boolean }) {
  const { enabled, label } = useCommand(id);
  return <Button small disabled={!enabled} onClick={() => runCommand(id)} className={icon ? '' : 'no-icon'}>{children ?? label}</Button>;
}

// ── Nothing selected ──────────────────────────────────────────────────────

export const BOARD_COLORS = [
  { value: '#ffffff', color: '#ffffff', name: 'White' }, { value: '#000000', color: '#000000', name: 'Black' }, { value: '#f4e9d0', color: '#f4e9d0', name: 'Wood' }, { value: '#d9d9d9', color: '#d9d9d9', name: 'Grey' },
] as const;
const LINE_COLORS = [
  { value: '#000000', color: '#000000', name: 'Black' }, { value: '#ffffff', color: '#ffffff', name: 'White' }, { value: '#c1121f', color: '#c1121f', name: 'Red' }, { value: '#1d4ed8', color: '#1d4ed8', name: 'Blue' },
] as const;

function Facts() {
  const result = useAnalysis((s) => s.result);
  const unit = useDoc().displayUnit;
  if (!result || result.facts.inkMm === 0) return null;
  const { facts, speeds } = result;
  const rows: [string, string][] = [
    [facts.lap ? 'Lap' : 'Start to finish', facts.routeMm === null ? 'No complete route yet' : formatDistance(facts.routeMm)],
    ['All lines', formatDistance(facts.inkMm)],
    ['Bends', `${facts.bends}${facts.corners ? ` and ${countOf(facts.corners, 'sharp corner')}` : ''}`],
    ['Tightest bend', facts.tightestMm === null ? 'None' : `Radius ${formatLength(facts.tightestMm, unit)}`],
    ['Junctions', String(facts.junctions)],
  ];
  if (speeds) rows.push(['Fastest possible run', `About ${speeds.seconds.toFixed(1)} s`]);
  return (
    <Section title="Track facts">
      <dl className="facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </Section>
  );
}

function Whole() {
  const doc = useDoc();
  const { board, line, titleBlock } = doc;
  const block = (key: keyof typeof titleBlock, value: string) => edit('Change title block', (d) => ({ ...d, titleBlock: { ...d.titleBlock, [key]: value } }));
  const colours = (boardColor: string, lineColor: string) => edit('Change colours', (d) => ({ ...d, board: { ...d.board, color: boardColor }, line: { ...d.line, color: lineColor } }));
  const isLight = board.color === '#ffffff' && line.color === '#000000';
  const isDark = board.color === '#000000' && line.color === '#ffffff';
  return (
    <>
      <Section title="Board" action={<button type="button" className="link" onClick={() => runCommand('board')}>Sizes…</button>}>
        <NumberField label="Width" value={board.widthMm} min={50} max={50000} step={10} onChange={(v) => edit('Change board', (d) => ({ ...d, board: { ...d.board, widthMm: v } }), { merge: 'board width' })} />
        <NumberField label="Height" value={board.heightMm} min={50} max={50000} step={10} onChange={(v) => edit('Change board', (d) => ({ ...d, board: { ...d.board, heightMm: v } }), { merge: 'board height' })} />
        <Segmented
          label="Style" value={isLight ? 'light' : isDark ? 'dark' : null} options={[{ value: 'light', label: 'Black on white' }, { value: 'dark', label: 'White on black' }]}
          onChange={(v) => (v === 'light' ? colours('#ffffff', '#000000') : colours('#000000', '#ffffff'))}
        />
        <ColorField label="Board colour" value={board.color} choices={BOARD_COLORS} onChange={(color) => edit('Change colour', (d) => ({ ...d, board: { ...d.board, color } }), { merge: 'board colour' })} />
      </Section>
      <Section title="Line">
        <NumberField label="Width" hint="Every line without a width of its own" value={line.widthMm} min={1} max={500} step={1} onChange={(v) => edit('Change line width', (d) => ({ ...d, line: { ...d.line, widthMm: v } }), { merge: 'line width' })} />
        <ColorField label="Line colour" value={line.color} choices={LINE_COLORS} onChange={(color) => edit('Change colour', (d) => ({ ...d, line: { ...d.line, color } }), { merge: 'line colour' })} />
      </Section>
      <Facts />
      <Section title="Units">
        <Segmented<LengthUnit> label="Show lengths in" value={doc.displayUnit} options={[{ value: 'mm', label: 'mm' }, { value: 'cm', label: 'cm' }, { value: 'in', label: 'inch' }]} onChange={(displayUnit) => edit('Change unit', (d) => ({ ...d, displayUnit }))} />
      </Section>
      <Section title="Printed on the sheets">
        <TextField label="Event" value={titleBlock.event} placeholder="Name and date" onChange={(v) => block('event', v)} />
        <TextField label="Drawn by" value={titleBlock.designer} placeholder="Left out when empty" onChange={(v) => block('designer', v)} />
        <TextField label="Notes" value={titleBlock.notes} lines={3} maxLength={1000} onChange={(v) => block('notes', v)} />
      </Section>
    </>
  );
}

// ── Any selection ─────────────────────────────────────────────────────────

const ORDER: readonly { move: OrderMove; label: string }[] = [
  { move: 'front', label: 'To front' }, { move: 'forward', label: 'Forward' }, { move: 'backward', label: 'Backward' }, { move: 'back', label: 'To back' },
];

/** What every element has: its layer, its place in the stack, lock and visibility. */
export function Common({ elements }: { elements: readonly TrackElement[] }) {
  const layers = useDoc().layers;
  const ids = new Set(elements.map((e) => e.id));
  const layer = elements.every((e) => e.layerId === elements[0].layerId) ? elements[0].layerId : null;
  const only = elements.length === 1 ? elements[0] : null;
  return (
    <Section title="Layer">
      <Select label="On layer" wide value={layer} options={layers.map((l) => ({ value: l.id, label: l.prints ? l.name : `${l.name} (does not print)` }))} onChange={(layerId) => edit('Move to layer', (doc) => changeElements(doc, ids, (e) => ({ ...e, layerId })))} />
      <div className="field field-wide">
        <span className="field-label">Order</span>
        <div className="segmented">
          {ORDER.map((o) => <button key={o.move} type="button" onClick={() => edit('Change order', reorderElements(currentDoc(), get().selection, o.move))}>{o.label}</button>)}
        </div>
      </div>
      {only && (
        <>
          <Toggle label="Locked" checked={only.locked ?? false} onChange={(on) => setFlag(only.id, 'locked', on)} />
          <Toggle label="Hidden" checked={only.hidden ?? false} onChange={(on) => setFlag(only.id, 'hidden', on)} />
        </>
      )}
    </Section>
  );
}

function Name({ element }: { element: TrackElement }) {
  return (
    <TextField
      bare label="Name" value={element.name ?? ''} placeholder={nameOf({ ...element, name: undefined } as TrackElement)} maxLength={120}
      onChange={(v) => change(element, 'Rename', (e) => { const { name: _, ...rest } = e; return (v.trim() ? { ...rest, name: v.trim() } : rest) as TrackElement; })}
    />
  );
}

export function Properties() {
  const doc = useDoc();
  const selection = useStudio((s) => s.selection);
  const inPoints = useStudio((s) => s.tool === 'points');
  const chosen = doc.elements.filter((e) => selection.has(e.id));
  if (chosen.length === 0) return <Whole />;
  if (chosen.length > 1) return <><Several elements={chosen} /><Common elements={chosen} /></>;
  const [element] = chosen;
  return (
    <>
      <div className="who">
        <Name element={element} />
        <IconButton icon={element.locked ? 'lock' : 'unlock'} label={element.locked ? 'Unlock' : 'Lock'} pressed={element.locked ?? false} tip="left" onClick={() => runCommand('lock')} />
        <IconButton icon="trash" label="Delete" tip="left" onClick={() => runCommand('delete')} />
      </div>
      {element.locked ? <p className="note">This is locked, so it cannot be changed.</p> : (
        <>
          {inPoints && (element.type === 'path' || element.type === 'zone') && <PointFields element={element} />}
          <ElementFields element={element} />
        </>
      )}
      <Common elements={chosen} />
    </>
  );
}
