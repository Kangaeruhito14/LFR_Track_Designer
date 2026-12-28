/** Fields for more than one selected thing. */
import { boundsOf } from '@/core/document/bounds';
import { kindName } from '@/core/document/make';
import type { ComponentElement, Id, PathElement, TrackElement } from '@/core/document/types';
import * as B from '@/core/geometry/bounds';
import { countOf, formatLength } from '@/core/units';
import { Button, IconButton } from '@/ui/Button';
import type { IconName } from '@/ui/Icon';
import { looseChosen } from '../commands/arrange';
import { type CommandId, runCommand, useCommand } from '../commands/table';
import { selectOnly, useDoc, useStudio } from '../state/store';
import { ElementFields, Stroke } from './fields';
import { CommandButton, Section } from './parts';

function CommandIcon({ id, icon }: { id: CommandId; icon: IconName }) {
  const { enabled, label } = useCommand(id);
  return <IconButton icon={icon} label={label} disabled={!enabled} onClick={() => runCommand(id)} />;
}

/** Narrows a mixed selection down to one kind, so that all gaps or all zigzags can be changed together. */
function Kinds({ elements }: { elements: readonly TrackElement[] }) {
  const kinds = new Map<string, Id[]>();
  for (const e of elements) {
    const ids = kinds.get(kindName(e));
    if (ids) ids.push(e.id);
    else kinds.set(kindName(e), [e.id]);
  }
  if (kinds.size < 2) return null;
  return (
    <Section title="Select only">
      <div className="buttons">
        {[...kinds].map(([name, ids]) => <Button key={name} small onClick={() => selectOnly(ids)}>{name} <small>{ids.length}</small></Button>)}
      </div>
    </Section>
  );
}

const isLine = (e: TrackElement): e is PathElement | ComponentElement => e.type === 'path' || e.type === 'component';

export function Several({ elements }: { elements: readonly TrackElement[] }) {
  const doc = useDoc();
  const loose = useStudio(looseChosen);
  const box = boundsOf(doc, new Set(elements.map((e) => e.id)));
  const free = elements.filter((e) => !e.locked);
  const locked = elements.length - free.length;
  const lines = free.filter(isLine);
  const alike = free.length > 0 && free.every((e) => e.type === free[0].type);
  return (
    <>
      <div className="who"><p className="who-many">{countOf(elements.length, 'thing')} selected</p><IconButton icon="trash" label="Delete" tip="left" onClick={() => runCommand('delete')} /></div>
      {!B.isEmpty(box) && <p className="note">{formatLength(B.width(box), doc.displayUnit)} × {formatLength(B.height(box), doc.displayUnit)} together</p>}
      {locked > 0 && <p className="note">{countOf(locked, 'thing')} {locked === 1 ? 'is locked and keeps its' : 'are locked and keep their'} look and place.</p>}
      <Kinds elements={elements} />
      {alike && <ElementFields all={free} />}
      {!alike && lines.length > 0 && (
        <Section title="Lines">
          <Stroke all={lines} />
          <div className="buttons"><CommandButton id="join" /><CommandButton id="round" /><CommandButton id="reverse" /><CommandButton id="convert" /></div>
        </Section>
      )}
      {loose > 0 && (
        <Section title="Line up">
          <div className="icon-row">
            <CommandIcon id="alignLeft" icon="alignLeft" /><CommandIcon id="alignCentre" icon="alignCentre" /><CommandIcon id="alignRight" icon="alignRight" />
            <span className="icon-gap" />
            <CommandIcon id="alignTop" icon="alignTop" /><CommandIcon id="alignMiddle" icon="alignMiddle" /><CommandIcon id="alignBottom" icon="alignBottom" />
            <span className="icon-gap" />
            <CommandIcon id="spreadX" icon="spreadX" /><CommandIcon id="spreadY" icon="spreadY" />
          </div>
        </Section>
      )}
      <Section title="Together">
        <div className="buttons">
          <CommandButton id="group" /><CommandButton id="ungroup" /><CommandButton id="duplicate" />
          {loose > 0 && <><CommandButton id="turnRight" /><CommandButton id="flipX" /><CommandButton id="flipY" /></>}
          <CommandButton id="keepPart" />
        </div>
      </Section>
    </>
  );
}
